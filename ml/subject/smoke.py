"""Small deterministic synthetic execution check. Never a quality benchmark."""
import torch
from model import ChompSubject,ExportSubject,loss_fn
def main():
    torch.manual_seed(12);torch.set_num_threads(2)
    m=ChompSubject()
    x=torch.randn(2,3,128,128)
    y=torch.zeros(2,128,128,dtype=torch.long)
    y[:,15:85,20:60]=1;y[:,80:110,75:105]=2;y[:,10:30,90:120]=3;y[:,:4]=255
    opt=torch.optim.AdamW(m.parameters(),lr=1e-3)
    for _ in range(2):
        opt.zero_grad();loss=loss_fn(m.stages(x),y)
        assert torch.isfinite(loss);loss.backward();opt.step()
    m.eval()
    with torch.no_grad(): result=ExportSubject(m)(x)
    assert result.shape==(2,1,128,128) and torch.isfinite(result).all()
    print("PASS model forward/backward and export wrapper; no photographic quality claim")
if __name__=="__main__": main()
