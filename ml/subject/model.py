"""Chomp-owned global-context and detail-refinement semantic and alpha matting model, v3."""
import torch
from torch import nn
import torch.nn.functional as F

def conv(a,b,k=3,stride=1,dilation=1,groups=1):
    return nn.Sequential(nn.Conv2d(a,b,k,stride=stride,padding=dilation*(k//2),dilation=dilation,groups=groups,bias=False),
                         nn.BatchNorm2d(b),nn.SiLU())

class Residual(nn.Module):
    def __init__(self,a,b,stride=1):
        super().__init__()
        self.body=nn.Sequential(conv(a,b,1),conv(b,b,3,stride=stride,groups=b),
                                nn.Conv2d(b,b,1,bias=False),nn.BatchNorm2d(b))
        self.skip=nn.Identity() if a==b and stride==1 else nn.Sequential(nn.Conv2d(a,b,1,stride=stride,bias=False),nn.BatchNorm2d(b))
        self.act=nn.SiLU()
    def forward(self,x): return self.act(self.body(x)+self.skip(x))

class GlobalContext(nn.Module):
    def __init__(self,c):
        super().__init__()
        self.local=conv(c,64,1)
        self.paths=nn.ModuleList([conv(c,64,3,dilation=d) for d in (2,4,8)])
        # No batch norm on pooled 1x1 descriptor: supports single-image training.
        self.scene=nn.Sequential(nn.AdaptiveAvgPool2d(1),nn.Conv2d(c,64,1),nn.SiLU())
        self.fuse=conv(320,c,1)
    def forward(self,x):
        global_features=self.scene(x).expand(-1,-1,x.shape[2],x.shape[3])
        return x+self.fuse(torch.cat([self.local(x),*[m(x) for m in self.paths],global_features],1))

def up(x,skip,block):
    return block(torch.cat([F.interpolate(x,size=skip.shape[-2:],mode="bilinear",align_corners=False),skip],1))

class ChompSubject(nn.Module):
    def __init__(self):
        super().__init__()
        self.stem=conv(3,24,3,2)
        self.e2=nn.Sequential(Residual(24,48,2),Residual(48,48))
        self.e3=nn.Sequential(Residual(48,96,2),Residual(96,96))
        self.e4=nn.Sequential(Residual(96,160,2),Residual(160,160),Residual(160,160))
        self.e5=nn.Sequential(Residual(160,256,2),Residual(256,256),GlobalContext(256))
        self.d4=nn.Sequential(conv(256+160,128,1),Residual(128,128))
        self.d3=nn.Sequential(conv(128+96,96,1),Residual(96,96))
        self.d2=nn.Sequential(conv(96+48,64,1),Residual(64,64))
        self.d1=nn.Sequential(conv(64+24,32,1),Residual(32,32))
        self.semantic=nn.Conv2d(64,4,1)
        self.coarse=nn.Conv2d(32,4,1)
        # Full-resolution detail branch sees RGB, decoded features and semantic
        # probabilities. It predicts a bounded residual and an edge confidence.
        self.detail=nn.Sequential(conv(3+32+4,24,1),Residual(24,24),Residual(24,24))
        self.boundary=nn.Conv2d(24,1,1)
        self.residual=nn.Conv2d(24,4,1)
        # Separate fractional coverage from categorical recognition. Start from
        # the semantic result rather than an arbitrary random matte.
        self.alpha_residual=nn.Conv2d(24,1,1)
        nn.init.zeros_(self.alpha_residual.weight); nn.init.zeros_(self.alpha_residual.bias)
    def stages(self,x):
        a=self.stem(x); b=self.e2(a); c=self.e3(b); d=self.e4(c); e=self.e5(d)
        q=up(e,d,self.d4); q=up(q,c,self.d3); q=up(q,b,self.d2)
        semantic=self.semantic(q)
        q=up(q,a,self.d1)
        size=x.shape[-2:]
        coarse=F.interpolate(self.coarse(q),size=size,mode="bilinear",align_corners=False)
        feature=F.interpolate(q,size=size,mode="bilinear",align_corners=False)
        detail=self.detail(torch.cat([x,feature,coarse.softmax(1)],1))
        boundary=self.boundary(detail)
        # Semantic uncertainty and learned boundaries jointly permit corrections.
        uncertainty=1-coarse.softmax(1).amax(1,keepdim=True)
        gate=torch.maximum(boundary.sigmoid(),uncertainty)
        logits=coarse+4*torch.tanh(self.residual(detail))*gate
        alpha=subject_logit(logits)+6*torch.tanh(self.alpha_residual(detail))*gate
        return logits,F.interpolate(semantic,size=size,mode="bilinear",align_corners=False),boundary,alpha
    def forward(self,x): return self.stages(x)[0]

def subject_logit(classes):
    return torch.logsumexp(classes[:,1:],dim=1,keepdim=True)-classes[:,:1]

class ExportSubject(nn.Module):
    def __init__(self,model):
        super().__init__(); self.model=model
    def forward(self,rgb): return self.model.stages(rgb)[3]

def loss_fn(stages,target,alpha_target=None):
    classes,aux,boundary,alpha=stages
    valid=target!=255
    if not valid.any(): raise ValueError("No labeled pixels in training batch")
    weights=classes.new_tensor([1.,2.,2.,1.5])
    categorical=F.cross_entropy(classes,target,ignore_index=255,weight=weights)
    auxiliary=F.cross_entropy(aux,target,ignore_index=255,weight=weights)
    logits=subject_logit(classes)[:,0]
    foreground=(target>0)&valid
    p=logits.sigmoid()[valid]; y=foreground[valid].float()
    # Tversky puts extra weight on false negatives (hands, limbs, fur).
    tp=(p*y).sum(); fn=((1-p)*y).sum(); fp=(p*(1-y)).sum()
    tversky=1-(tp+1)/(tp+.65*fn+.35*fp+1)
    binary=F.binary_cross_entropy_with_logits(logits[valid],y)
    fg=foreground.float().unsqueeze(1)
    band=(F.max_pool2d(fg,5,1,2)+F.max_pool2d(-fg,5,1,2))[:,0]>0
    # Ignore ambiguous edges adjacent to unlabeled/padded regions.
    clean=F.max_pool2d((~valid).float().unsqueeze(1),5,1,2)[:,0]==0
    edge_valid=valid&clean
    edge_target=band&edge_valid
    if edge_valid.any():
        edge_loss=F.binary_cross_entropy_with_logits(boundary[:,0][edge_valid],band[edge_valid].float(),pos_weight=classes.new_tensor(4.))
    else: edge_loss=binary*0
    detail=F.binary_cross_entropy_with_logits(logits[edge_target],foreground[edge_target].float()) if edge_target.any() else binary*0
    # True continuous alpha labels are optional; hard class annotations must
    # not pretend to provide accurate hair/transparency mattes.
    alpha=alpha[:,0]; predicted=alpha.sigmoid()
    matte=F.binary_cross_entropy_with_logits(alpha[valid],foreground[valid].float())*.2
    if alpha_target is not None:
        known=alpha_target>=0
        if known.any():
            # Soft alpha targets are authoritative where present, including
            # mixed pixels whose semantic class is deliberately ignored.
            soft=alpha_target.clamp(0,1)
            fractional=known&(soft>.01)&(soft<.99)
            weight=1+4*fractional.float()
            matte=((predicted-soft).abs()*weight)[known].mean()+.5*F.binary_cross_entropy_with_logits(alpha[known],soft[known])
            gradients=[]
            for dim in (1,2):
                left=predicted.narrow(dim,0,predicted.shape[dim]-1)
                right=predicted.narrow(dim,1,predicted.shape[dim]-1)
                target_left=soft.narrow(dim,0,soft.shape[dim]-1)
                target_right=soft.narrow(dim,1,soft.shape[dim]-1)
                pair=known.narrow(dim,0,known.shape[dim]-1)&known.narrow(dim,1,known.shape[dim]-1)
                if pair.any(): gradients.append(((right-left)-(target_right-target_left)).abs()[pair].mean())
            if gradients: matte=matte+.5*sum(gradients)/len(gradients)
    return categorical+.35*auxiliary+binary+tversky+.5*detail+.25*edge_loss+matte
