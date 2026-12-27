import re,subprocess,sys
from weasyprint import HTML
import os
R=os.path.dirname(os.path.abspath(__file__))
D=os.environ.get('GAME_DIR',os.path.join(R,'..','..','game')).rstrip('/')+'/'
O=os.environ.get('OUT_DIR',os.path.join(R,'..','out')).rstrip('/')+'/';os.makedirs(O,exist_ok=True)
def css(W,H):
    s=open(D+'style.css').read();s=re.sub(r'/\*.*?\*/','',s,flags=re.S)
    def block(s,pat,ev):
        out='';i=0
        while True:
            m=re.compile(pat).search(s,i)
            if not m:return out+s[i:]
            out+=s[i:m.start()];d=1;j=m.end()
            while d:d+={'{':1,'}':-1}.get(s[j],0);j+=1
            if ev(m[1]):out+=s[m.end():j-1]
            i=j
    s=block(s,r'@container app \(([^)]*)\)\s*\{',lambda q:(H if 'height' in q else W)<=float(re.search(r'[\d.]+',q)[0]));s=block(s,r'@media\s*([^{]*)\{',lambda q:False)
    u=lambda x:(lambda n:n*W/100 if x.strip().endswith('cqw') else n*H/100 if x.strip().endswith('cqh') else n)(float(re.match(r'\s*[\d.]+',x)[0]))
    s=re.sub(r'clamp\(([^,]+),([^,]+),([^)]+)\)',lambda m:'%.1fpx'%min(max(u(m[1]),u(m[2])),u(m[3])),s)
    s=re.sub(r'min\(([\d.]+cqw), (\d+px)\)',lambda m:'%.1fpx'%min(u(m[1]),u(m[2])),s);s=re.sub(r'([\d.]+)cq([wh])',lambda m:'%.1fpx'%u(m[0]),s)
    s=re.sub(r'env\([^)]*\)','0px',s)
    for v in 'trbl':s=s.replace('var(--%s)'%v,'0px')
    s=re.sub(r'min\(100%, (\d+)px\)',lambda m:'%dpx'%min(W-36,int(m[1])),s).replace('minmax(0, 1fr)','1fr').replace('minmax(0, 1.12fr)','1.12fr')
    s=re.sub(r'aspect-ratio: 16 / 10;','height:%dpx;'%(max(76,min(176,.105*W))*10/16),s)
    return s
def shot(name,W,H,panel,html):
    h=open(D+'index.html').read();h=re.sub(r'<script.*?</script>|<link[^>]*>','',h,flags=re.S)
    if panel!='menu':h=h.replace('id="%s" class="sheet" hidden'%panel,'id="%s" class="sheet"'%panel)
    for k,v in html.items():h=re.sub(r'(<[^>]*id="%s"[^>]*>)'%k,lambda m:m[1]+v,h) if not k.startswith('f') else re.sub(r'(<fieldset id="%s"><legend>[^<]*</legend>)'%k,lambda m:m[1]+v,h)
    h=h.replace('</head>','<style>@page{size:%dpx %dpx;margin:0}%s html,body{width:%dpx;height:%dpx} #app{width:%dpx;height:%dpx} .sheet{width:%dpx;height:%dpx} #menu{width:%dpx;height:%dpx} canvas{display:none} body,h2,h1{font-family:"WenQuanYi Zen Hei"!important} svg text{font-family:"WenQuanYi Zen Hei"} </style></head>'%(W,H,css(W,H),*[W,H]*4))
    h=h.replace('<button','<b').replace('</button','</b');h=re.sub(r'(?<![\w-])button(?=[\s:{,\[.])','b',h).replace('</style>',' b{display:inline-block;text-align:center;line-height:42px!important;font-weight:500} .go{line-height:42px!important} legend{float:none;display:block} dd{font-weight:500}</style>',1)
    HTML(string=h,base_url=D).write_pdf(O+f'l_{name}.pdf');subprocess.run(['pdftoppm','-r','96','-singlefile','-jpeg',O+f'l_{name}.pdf',O+'l_'+name])
M={'bg':'<img class="on" src="poster-br16.jpg">','info':'<p class="gp">2016 年巴西大奖赛，维斯塔潘，第 55 至 71 圈，压缩成一圈</p><h2>雨线上的十六圈</h2><p class="goal">从第 11 名追到第 3 名，要超过 8 辆车。</p><p class="best">“进阶”最好成绩：第 3 名，1:31.2</p><div class="row"><button class="go">开始</button><button>当年发生了什么</button></div>','thumbs':''.join(f'<button aria-pressed="{"true" if i==2 else "false"}"><img src="poster-{a}.jpg"><span>{y}</span></button>' for i,(a,y) in enumerate([('br08',2008),('gb20',2020),('br16',2016),('ad21',2021)]))}
o=lambda *a,n=0:''.join('<button aria-checked="%s">%s</button>'%('true' if i==n else 'false',t) for i,t in enumerate(a))
B=dict(M,**{'fAid':''+o('新手','标准','进阶','硬核',n=2),'aidNote':'有循迹和防抱死，弯里帮你带一点方向。对手按真实速度跑，抓地力没有加成。','fAuto':''+o('关','开'),'fSens':''+o('低','中','高',n=1),'fLine':''+o('显示','隐藏'),'fSnd':''+o('开','关'),'fQ':''+o('自动','流畅','均衡','精细','极高','极致'),'qNote':'自动选了“极致”。电脑最高，按 RTX 4070 这一级准备，超采样渲染。','fFps':''+o('关','开'),'gName':'NVIDIA GeForce RTX 4070','gSize':'2400 × 1350','gFps':'142 帧每秒'})
R=dict(M,**{'rK':'2021 年阿布扎比大奖赛','rT':'你是世界冠军','rR':'第 1 名冲线，领先 8.1 秒，你是世界冠军。','rS':'<dt>用时</dt><dd>1:37.0</dd><dt>领先汉密尔顿</dt><dd>8.11 秒</dd><dt>碰撞</dt><dd>1 次</dd><dt>难度</dt><dd>标准</dd>','rH':'他领先 2.256 秒冲线，赢得第一个世界冠军。安全车的处理方式至今仍有争议。','rA':'下一关','rB':'再开一次'})
K=dict(M,**{'bK':'2008 年巴西大奖赛，第 71 圈，共 71 圈','bT':'最后一弯的冠军','bG':'追回 13 秒，终点前超过格洛克，至少第 5 名完赛。','bH':'雨越下越大，抓地力一路下降。出弯油门要慢慢给，车尾一滑就松油门、往滑的方向打。','bC':'左下角滑动转向，右下角按油门和刹车。路上的虚线是参考线，变红就该刹车。'})
Y=dict(M,**{'sK':'2008 年巴西大奖赛，英特拉格斯','sT':'最后一弯的冠军','sN':'对手的用时按当年的差距设定，超车点会随你的速度变化。','sB':'<p>赛前只要第 5 名就能夺冠。第 69 圈大雨落下，维特尔超过汉密尔顿，他掉到第 6。</p><p>最后一圈开始时，他落后维特尔 0.754 秒，落后仍用干胎的格洛克 13.144 秒。马萨已经冲线获胜，法拉利车房开始庆祝。</p><p>格洛克在湿地上只能慢慢滑行，最后一圈用了约 1 分 44 秒。维特尔和汉密尔顿在最后几个弯先后超过他。汉密尔顿第 5 名冲线，以 98 比 97 赢得第一个世界冠军。</p>'})
import json
subprocess.run(['node',os.path.join(R,'keys.js')],check=True);J=json.load(open(O+'keys.json'));KY=lambda k,t,n:dict(M,**{'kT':t,'kMap':J[k][0],'kL':''.join(f'<dt>{a}</dt><dd>{b}</dd>' for a,b in J[k][1]),'kN':n})
for k in B:
    if k in('fHalo',):pass
B.update(fHalo=o('完整','半透明','隐藏'),fFov=o('窄','标准','宽',n=1),fSh=o('低','标准','高',n=1),fSz=o('靠前','标准','靠后',n=1),fCam=o('强','弱','关'))
ALL=[('menu',780,360,'menu',M),('menupc',1600,900,'menu',M),('set',780,360,'settings',B),('setpc',1600,900,'settings',B),('res',780,360,'result',R),('brief',780,360,'brief',K),('story',780,360,'story',Y),('keys',1400,790,'keys',KY('k','键盘按键','也可以用手柄：接上后按任意键，这里会换成手柄的按键图。')),('keysx',1400,790,'keys',KY('x','手柄按键','转向和踏板都是模拟量，推多少给多少。')),('keysp',780,360,'keys',KY('p','手柄按键','转向和踏板都是模拟量，推多少给多少。'))]
for n,W,H,p,h in ALL:
    if len(sys.argv)<2 or n in sys.argv[1:]:shot(n,W,H,p,h)
