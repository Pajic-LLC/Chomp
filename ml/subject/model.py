"""Pajic-owned compact semantic encoder/decoder, trained from scratch."""
import torch
from torch import nn
import torch.nn.functional as F

def block(a, b):
    return nn.Sequential(nn.Conv2d(a,b,3,padding=1,bias=False),nn.BatchNorm2d(b),nn.SiLU(),
                         nn.Conv2d(b,b,3,padding=1,bias=False),nn.BatchNorm2d(b),nn.SiLU())

class ChompSubject(nn.Module):
    def __init__(self):
        super().__init__()
        self.e1, self.e2, self.e3, self.e4 = block(3,24), block(24,48), block(48,96), block(96,160)
        self.context = nn.Sequential(nn.Conv2d(160,160,3,padding=2,dilation=2,bias=False),nn.BatchNorm2d(160),nn.SiLU(),
                                     nn.Conv2d(160,160,3,padding=4,dilation=4,bias=False),nn.BatchNorm2d(160),nn.SiLU())
        self.d3, self.d2, self.d1 = block(160+96,96),block(96+48,48),block(48+24,24)
        self.classifier = nn.Conv2d(24,4,1)
    def forward(self,x):
        a=self.e1(x); b=self.e2(F.max_pool2d(a,2)); c=self.e3(F.max_pool2d(b,2)); d=self.e4(F.max_pool2d(c,2))
        d=d+self.context(d)
        def up(v,skip,decoder):
            return decoder(torch.cat((F.interpolate(v,size=skip.shape[-2:],mode="bilinear",align_corners=False),skip),1))
        return self.classifier(up(up(up(d,c,self.d3),b,self.d2),a,self.d1))

def subject_logit(classes):
    # Probability of person OR animal OR intended object, versus background.
    return torch.logsumexp(classes[:,1:],dim=1,keepdim=True)-classes[:,:1]

class ExportSubject(nn.Module):
    def __init__(self,model):
        super().__init__()
        self.model=model
    def forward(self,rgb):
        return subject_logit(self.model(rgb))

def loss_fn(classes,target):
    valid=target!=255
    if not valid.any():
        raise ValueError("No labeled pixels in training batch")
    categorical=F.cross_entropy(classes,target,ignore_index=255,weight=classes.new_tensor([1.,2.,2.,1.5]))
    logits=subject_logit(classes)[:,0]
    foreground=(target>0)&valid
    p=logits.sigmoid()[valid]; y=foreground[valid].float()
    dice=1-(2*(p*y).sum()+1)/(p.sum()+y.sum()+1)
    binary=F.binary_cross_entropy_with_logits(logits[valid],y)
    # Extra weight on genuine annotated boundaries, not background texture.
    fg=foreground.float().unsqueeze(1)
    band=(F.max_pool2d(fg,3,1,1)+F.max_pool2d(-fg,3,1,1))[:,0]>0
    boundary=band&valid
    edge=F.binary_cross_entropy_with_logits(logits[boundary],foreground[boundary].float()) if boundary.any() else binary*0
    return categorical+binary+dice+.5*edge
