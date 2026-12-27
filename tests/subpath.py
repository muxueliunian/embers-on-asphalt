# 子路径独立运行检查：只在 /embers-on-asphalt/ 下提供文件，逐个取页面引用到的地址。python tests/subpath.py [目录]
import threading,http.server,urllib.request,re,os,sys
from urllib.parse import urljoin
R=sys.argv[1] if len(sys.argv)>1 else os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','game')
class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(s,p):
        p=p.split('?')[0]
        return R+p[len('/embers-on-asphalt'):] if p.startswith('/embers-on-asphalt/') else '/nonexistent'
    def log_message(*a):pass
class S(http.server.ThreadingHTTPServer):
    def handle_error(*a):pass
s=S(('127.0.0.1',8931),H);threading.Thread(target=s.serve_forever,daemon=True).start()
op=urllib.request.build_opener(urllib.request.ProxyHandler({}))
B='http://127.0.0.1:8931/embers-on-asphalt/';h=op.open(B).read().decode();u=set(re.findall(r'(?:src|href)="([^"$]+)"',h));js=''.join(open(os.path.join(d,f),encoding='utf-8').read() for d,_,F in os.walk(R+'/js') for f in F if f!='three.min.js')
u|=set(re.findall(r'url\(([^)]+)\)',open(R+'/style.css',encoding='utf-8').read()))|{f'poster-{x}.jpg' for x in('br08','gb20','br16','ad21','br26','ad26','sp_int','sp_sil','sp_yas')}|{'tex/'+f for f in os.listdir(R+'/tex')}|{'geo/'+f for f in os.listdir(R+'/geo')}
bad=[]
for x in sorted(u):
    if x.startswith('https://fonts'):continue
    try:op.open(urljoin(B,x)).read()
    except Exception as e:bad.append((x,str(e)))
print('检查',len(u),'个地址，失败',bad,'外部地址',[x for x in u if x.startswith('http')]);print('脚本里的外部地址',set(re.findall(r'https?://[^\s"\'`)]+',js)))
sys.exit(1 if bad else 0) # 有读不到的地址就算失败，部署会停下
