import re,sys,subprocess
from weasyprint import HTML
import os
R=os.path.dirname(os.path.abspath(__file__))
D=os.path.join(R,'..','..','game')+'/'
O=os.path.join(R,'..','out')+'/';os.makedirs(O,exist_ok=True)
def css(W,H):
    s=open(D+'style.css').read()
    # 手工求值媒体查询
    def ev(q):
        for alt in q.split(','):
            ok=True
            for c in re.findall(r'\(([^)]*)\)',alt):
                k,v=[x.strip() for x in c.split(':')]
                if k=='orientation': ok&=(v=='landscape')==(W>H)
                elif k=='max-height': ok&=H<=float(v[:-2])
                elif k=='min-height': ok&=H>=float(v[:-2])
                elif k=='min-width': ok&=W>=float(v[:-2])
                else: ok=False
            if ok:return True
        return False
    out='';i=0
    while True:
        m=re.compile(r'@media\s*([^{]*)\{').search(s,i)
        if not m: out+=s[i:];break
        out+=s[i:m.start()];d=1;j=m.end()
        while d: d+={'{':1,'}':-1}.get(s[j],0);j+=1
        if ev(m.group(1)): out+=s[m.end():j-1]
        i=j
    s=out
    def u(x):
        x=x.strip();n=float(re.match(r'[\d.]+',x).group());return n*W/100 if x.endswith('vw') else n*min(W,H)/100 if x.endswith('vmin') else n
    s=re.sub(r'clamp\(([^,]+),([^,]+),([^)]+)\)',lambda m:'%.1fpx'%min(max(u(m[1]),u(m[2])),u(m[3])),s)
    s=re.sub(r'env\([^)]*\)','0px',s)
    for v in 'trbl': s=s.replace('var(--%s)'%v,'0px')
    s=re.sub(r'min\(100%, 580px\)','%dpx'%min(W-28,580),s).replace('minmax(0, 1fr)','1fr')
    return s
def shot(name,W,H,panel,html):
    h=open(D+'index.html').read();h=re.sub(r'<script.*?</script>|<link[^>]*>','',h,flags=re.S)
    h=h.replace('<div id="reel" aria-label="选择关卡"></div>','<div id="reel">'+html.get('poster','')+'</div>').replace('<div id="dots"></div>','<div id="dots"><i class="on"></i><i></i><i></i><i></i></div>')
    if panel!='menu':
        h=h.replace('id="%s" class="sheet" hidden'%panel,'id="%s" class="sheet"'%panel)
        for k,v in html.items(): h=re.sub(r'(<[^>]*id="%s"[^>]*>)'%k,lambda m:m[1]+v,h)
    h=h.replace('</head>','<style>@page{size:%dpx %dpx;margin:0}%s html,body{width:%dpx;height:%dpx} .poster{width:%dpx;height:%dpx;%s} .sheet{background:#445;width:%dpx;height:%dpx} canvas{display:none} body{font-family:"WenQuanYi Zen Hei"} </style></head>'%(W,H,css(W,H),W,H,W,H,'' if W>H else 'grid-template-rows:%dpx auto;'%html['ph'] if 'ph' in html else '',W,H))
    HTML(string=h,base_url=D).write_pdf(O+'l.pdf');subprocess.run(['pdftoppm','-r','96','-singlefile','-jpeg',O+'l.pdf',O+'l_'+name])
if __name__=='__main__':
    P='<article class="poster" style="--tint:#56626b"><div class="pic"><img src="poster-br16.jpg"></div><div class="txt"><div class="yr">2016</div><p class="gp">2016 年巴西大奖赛，维斯塔潘</p><h2>雨线上的十六圈</h2><p class="goal">从第 11 名追到第 3 名，要超过 8 辆车。</p><div class="meta"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="none" stroke="#fff" stroke-width="4"/></svg><p>英特拉格斯，第 55 至 71 圈，压缩成一圈<br><span>还没有过关记录</span></p></div><div class="row"><button class="go">开始</button><button>当年发生了什么</button></div></div></article>'
    shot('menuP',412,860,'menu',{'poster':P,'ph':510});shot('menuL',844,390,'menu',{'poster':P})
    R={'rK':'2021 年阿布扎比大奖赛','rT':'你是世界冠军','rR':'第 1 名冲线，领先 8.1 秒，你是世界冠军。','rS':'<dt>用时</dt><dd>1:37.0</dd><dt>领先汉密尔顿</dt><dd>8.11 秒</dd><dt>碰撞</dt><dd>1 次</dd>','rH':'历史：领先 2.256 秒。他领先 2.256 秒冲线，赢得第一个世界冠军。安全车的处理方式至今仍有争议。','rA':'下一关','rB':'再开一次'}
    shot('resP',412,860,'result',R);shot('resL',844,390,'result',R)
    o=lambda *a:''.join('<button aria-checked="%s">%s</button>'%('true' if i==0 else 'false',t) for i,t in enumerate(a))
    F={'fAid':o('新手','标准','硬核'),'aidNote':'有循迹和防抱死，弯里帮你带一点方向，对手略放慢。','fAuto':o('关','开'),'fSens':o('低','中','高'),'fLine':o('显示','隐藏'),'fSnd':o('开','关'),'fQ':o('流畅','均衡','精细')}
    h={k:v for k,v in F.items()};shot('setP',412,860,'settings',h)
