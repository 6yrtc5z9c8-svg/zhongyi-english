# 第 2 週講義配圖：python3 figs_w2.py <輸出資料夾>
import matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager as fm
from matplotlib.patches import Circle, FancyArrowPatch, Polygon, Arc
import numpy as np, sys
for p in ['/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc']:
    try: fm.fontManager.addfont(p)
    except Exception: pass
plt.rcParams['font.family']=['Noto Sans CJK TC','DejaVu Sans']
G='#214e3d'; GOLD='#9A6E28'; GOLDL='#D4A94E'; RED='#b5452f'; BLUE='#2f5f8a'; GRAY='#888'; INK='#2b2b2b'
OUT=sys.argv[1]
def fig(h):
    f=plt.figure(figsize=(5.2,h),dpi=160); ax=f.add_axes([0,0,1,1]); ax.set_xlim(0,10); ax.set_ylim(0,h*10/5.2); ax.axis('off'); return f,ax
def save(f,n): f.savefig(f'{OUT}/{n}.png',facecolor='white'); plt.close(f)
def T(ax,x,y,s,fs=14,c=INK,**k): ax.text(x,y,s,ha=k.pop('ha','center'),va=k.pop('va','center'),fontsize=fs,color=c,**k)

# ---------- 立體畫法工具 ----------
def wedge(ax,x1,y1,x2,y2,c=INK,w=.16):
    dx,dy=x2-x1,y2-y1; L=np.hypot(dx,dy); nx,ny=-dy/L*w,dx/L*w
    ax.add_patch(Polygon([(x1,y1),(x2+nx,y2+ny),(x2-nx,y2-ny)],closed=True,fc=c,ec=c))
def dash(ax,x1,y1,x2,y2,c=INK,w=.16,n=7):
    dx,dy=x2-x1,y2-y1; L=np.hypot(dx,dy); nx,ny=-dy/L,dx/L
    for k in range(1,n+1):
        t=k/n; px,py=x1+dx*t,y1+dy*t; h=w*t
        ax.plot([px-nx*h,px+nx*h],[py-ny*h,py+ny*h],color=c,lw=1.6)
def line(ax,x1,y1,x2,y2,c=INK,lw=2): ax.plot([x1,x2],[y1,y2],color=c,lw=lw,solid_capstyle='round')
def lig(ax,x,y,s,c=INK,fs=15,bg=None):
    if bg: ax.add_patch(Circle((x,y),.36,fc=bg,ec='none',alpha=.18))
    T(ax,x,y,s,fs,c,fontweight='bold' if bg else 'normal')
OCT={'u':(0,1.3),'d':(0,-1.3),'l':(-1.3,0),'r':(1.3,0),'f':(-.72,-.9),'b':(.72,.9)}
def octa(ax,cx,cy,labels,s=1.0,mcol=G,colors={},mirror=False,en=()):
    # labels: dict pos->text；en: [(p1,p2)] 雙牙配位基
    pos={k:((-v[0] if mirror else v[0])*s,v[1]*s) for k,v in OCT.items()}
    for k,(dx,dy) in pos.items():
        x2,y2=cx+dx*.72,cy+dy*.72
        if k=='f': wedge(ax,cx,cy,x2,y2)
        elif k=='b': dash(ax,cx,cy,x2,y2)
        else: line(ax,cx,cy,x2,y2)
    for (p,q) in en:
        (x1,y1),(x2,y2)=[(cx+pos[k][0],cy+pos[k][1]) for k in (p,q)]
        mx,my=(x1+x2)/2,(y1+y2)/2; ox,oy=mx-cx,my-cy; L=np.hypot(ox,oy)
        bx,by=mx+ox/L*.55,my+oy/L*.55
        t=np.linspace(0,1,30); xs=(1-t)**2*x1+2*(1-t)*t*bx+t**2*x2; ys=(1-t)**2*y1+2*(1-t)*t*by+t**2*y2
        ax.plot(xs,ys,color=BLUE,lw=2.4); T(ax,bx+ox/L*.05,by+oy/L*.05,'en',12,BLUE,fontweight='bold')
    for k,(dx,dy) in pos.items():
        if k in labels: lig(ax,cx+dx,cy+dy,labels[k],colors.get(k,INK),bg=colors.get(k))
    ax.add_patch(Circle((cx,cy),.3,fc=mcol,ec='white',lw=1.5,zorder=5)); T(ax,cx,cy,'M',12,'white',fontweight='bold',zorder=6)

# 1 錯合物的四種形狀
f,ax=fig(10.0); H=10.0*10/5.2
def box(y,title,sub):
    T(ax,5,y,title,16,G,fontweight='bold'); T(ax,5,y-.62,sub,13,'#555')
# 直線
y0=H-1.0; box(y0,'配位數 2：直線','[Ag(NH₃)₂]⁺（d¹⁰）')
cy=y0-1.9; line(ax,3.2,cy,6.8,cy); lig(ax,2.7,cy,'NH₃'); lig(ax,7.3,cy,'NH₃')
ax.add_patch(Circle((5,cy),.32,fc=G,ec='white',zorder=5)); T(ax,5,cy,'Ag',11,'white',fontweight='bold',zorder=6)
# 四面體
y1=cy-1.5; box(y1,'配位數 4：四面體（109.5°）','[Zn(NH₃)₄]²⁺、[NiCl₄]²⁻')
cx,cy=5,y1-2.75
line(ax,cx,cy,cx,cy+1.25); lig(ax,cx,cy+1.6,'L')
line(ax,cx,cy,cx-1.25,cy-.55); lig(ax,cx-1.6,cy-.7,'L')
wedge(ax,cx,cy,cx+.45,cy-1.0); lig(ax,cx+.6,cy-1.35,'L')
dash(ax,cx,cy,cx+1.1,cy-.2); lig(ax,cx+1.5,cy-.2,'L')
ax.add_patch(Circle((cx,cy),.3,fc=G,ec='white',zorder=5)); T(ax,cx,cy,'M',12,'white',fontweight='bold',zorder=6)
# 平面四邊形
y2=cy-2.3; box(y2,'配位數 4：平面四邊形（90°）','d⁸：[Ni(CN)₄]²⁻、[PtCl₄]²⁻、順鉑')
cx,cy=5,y2-2.55
for dx,dy in [(-1.3,0),(1.3,0),(0,1.15),(0,-1.15)]:
    line(ax,cx,cy,cx+dx*.75,cy+dy*.75); lig(ax,cx+dx,cy+dy,'L')
ax.add_patch(Circle((cx,cy),.3,fc=G,ec='white',zorder=5)); T(ax,cx,cy,'M',12,'white',fontweight='bold',zorder=6)
# 八面體
y3=cy-2.15; box(y3,'配位數 6：八面體（90°）','[Co(NH₃)₆]³⁺、[Fe(CN)₆]³⁻')
octa(ax,5,y3-2.75,{k:'L' for k in OCT})
T(ax,5,.45,'實線楔形＝朝向你　虛線＝遠離你',13,'#555')
save(f,'cgeom')

# 2 幾何異構：順反、fac/mer
f,ax=fig(10.0); H=10.0*10/5.2
def sq(cx,cy,lab):  # lab 依序：左、右、上、下
    for (dx,dy),t in zip([(-1.3,0),(1.3,0),(0,1.12),(0,-1.12)],lab):
        line(ax,cx,cy,cx+dx*.66,cy+dy*.66); lig(ax,cx+dx,cy+dy,t,RED if t=='Cl' else INK,fs=14,bg=RED if t=='Cl' else None)
    ax.add_patch(Circle((cx,cy),.3,fc=G,ec='white',zorder=5)); T(ax,cx,cy,'Pt',11,'white',fontweight='bold',zorder=6)
y=H-.75; T(ax,5,y,'平面四邊形 MA₂B₂：[Pt(NH₃)₂Cl₂]',15,G,fontweight='bold')
sq(2.6,y-2.0,['H₃N','Cl','H₃N','Cl']); sq(7.4,y-2.0,['Cl','Cl','H₃N','H₃N'])
T(ax,2.6,y-3.65,'順式（兩個 Cl 夾 90°）',14); T(ax,2.6,y-4.2,'＝順鉑，抗癌',13,RED)
T(ax,7.4,y-3.65,'反式（兩個 Cl 夾 180°）',14); T(ax,7.4,y-4.2,'沒有抗癌活性',13,'#555')
y=y-5.1; T(ax,5,y,'八面體 MA₄B₂',15,G,fontweight='bold')
c={'u':RED,'r':RED}; octa(ax,2.6,y-2.1,{'u':'B','r':'B','l':'A','d':'A','f':'A','b':'A'},colors=c,s=.95)
c={'u':RED,'d':RED}; octa(ax,7.4,y-2.1,{'u':'B','d':'B','l':'A','r':'A','f':'A','b':'A'},colors=c,s=.95)
T(ax,2.6,y-4.0,'cis：兩個 B 相鄰',14); T(ax,7.4,y-4.0,'trans：兩個 B 相對',14)
y=y-4.85; T(ax,5,y,'八面體 MA₃B₃',15,G,fontweight='bold')
c={'u':RED,'r':RED,'f':RED}; octa(ax,2.6,y-2.1,{'u':'B','r':'B','f':'B','l':'A','d':'A','b':'A'},colors=c,s=.95)
c={'u':RED,'d':RED,'r':RED}; octa(ax,7.4,y-2.1,{'u':'B','d':'B','r':'B','l':'A','f':'A','b':'A'},colors=c,s=.95)
T(ax,2.6,y-4.0,'fac：三個 B 在同一面',14); T(ax,7.4,y-4.0,'mer：三個 B 排成一條經線',14)
T(ax,5,.4,'四面體的四個位置兩兩相鄰，沒有順反',13,'#555')
save(f,'cisomer')

# 3 光學異構 cis-[Co(en)2Cl2]+
f,ax=fig(7.6); H=7.6*10/5.2
T(ax,5,H-.7,'cis-[Co(en)₂Cl₂]⁺：一對鏡像異構物',15,G,fontweight='bold')
lab={'u':'Cl','r':'Cl'}; col={'u':RED,'r':RED}
octa(ax,2.55,H-3.2,lab,colors=col,en=[('l','f'),('d','b')],s=1.0)
octa(ax,7.45,H-3.2,lab,colors=col,en=[('l','f'),('d','b')],s=1.0,mirror=True)
ax.plot([5,5],[H-1.4,H-5.0],ls=(0,(4,3)),color=GRAY,lw=1.5); T(ax,5,H-5.35,'鏡面',13,GRAY)
T(ax,5,H-5.95,'怎麼轉都疊不起來 → 有光學異構物',14)
T(ax,5,H-6.9,'trans-[Co(en)₂Cl₂]⁺',15,G,fontweight='bold')
octa(ax,3.2,H-9.15,{'u':'Cl','d':'Cl'},colors={'u':RED,'d':RED},en=[('l','f'),('r','b')],s=1.0)
T(ax,6.9,H-8.7,'兩個 Cl 上下相對',14,ha='center'); T(ax,6.9,H-9.3,'有對稱面',14,ha='center'); T(ax,6.9,H-9.9,'→ 沒有光學異構物',14,RED,ha='center')
T(ax,5,.45,'合計：cis 一對 + trans 一個 = 3 個立體異構物',13,'#555')
save(f,'coptical')

# 4 d 軌域分裂
HH=9.4; f,ax=fig(HH); H=HH*10/5.2
def lv(x,y,n,w=.75,gap=.2,c=INK):
    tot=n*w+(n-1)*gap; x0=x-tot/2
    for k in range(n): ax.plot([x0+k*(w+gap),x0+k*(w+gap)+w],[y,y],color=c,lw=3)
    return x0,x0+tot
def panel(top,title,levels,note,delta=None):
    T(ax,5,top,title,15,G,fontweight='bold')
    y0=top-2.3; a,b=lv(1.25,y0,5,.3,.08,GRAY); T(ax,1.25,y0-.5,'自由離子',12,GRAY)
    ys=[]
    for (y,n,lab,c) in levels:
        yy=y0+y; ys.append(yy); l,r=lv(4.1,yy,n,.55,.15,c); ax.plot([b+.1,l-.1],[y0,yy],ls=':',color=GRAY,lw=1.2)
        T(ax,r+.3,yy,lab,13,c,ha='left')
    if delta:
        ax.annotate('',xy=(9.4,max(ys)),xytext=(9.4,min(ys)),arrowprops=dict(arrowstyle='<->',color=GOLD,lw=1.8)); T(ax,9.0,(max(ys)+min(ys))/2,delta,14,GOLD,fontweight='bold',ha='right')
    T(ax,5,top-4.3,note,13,'#555')
t1=H-.7; panel(t1,'八面體：6 個配位基在 x、y、z 軸上',[(1.2,2,'eg：dx²−y²、dz²',RED),(-.8,3,'t2g：dxy、dxz、dyz',G)],'eg 的電子雲正對配位基 → 能量升高',delta='Δo')
t2=t1-5.4; panel(t2,'四面體：配位基在軸和軸之間',[(.55,3,'t2：dxy、dxz、dyz',RED),(-.35,2,'e：dx²−y²、dz²',G)],'方向和八面體相反；Δt ≈ 4/9 Δo → 幾乎都高自旋',delta='Δt')
t3=t2-5.4; T(ax,5,t3,'平面四邊形：配位基在 x、y 軸上',15,G,fontweight='bold')
y0=t3-2.6; a,b=lv(1.25,y0,5,.3,.08,GRAY); T(ax,1.25,y0-.5,'自由離子',12,GRAY)
for (y,n,lab,c) in [(1.75,1,'dx²−y²（最高）',RED),(.5,1,'dxy',INK),(-.2,1,'dz²',INK),(-.9,2,'dxz、dyz',G)]:
    yy=y0+y; l,r=lv(4.1,yy,n,.55,.15,c); ax.plot([b+.1,l-.1],[y0,yy],ls=':',color=GRAY,lw=1.2); T(ax,r+.3,yy,lab,13,c,ha='left')
T(ax,5,t3-4.25,'d⁸ 的 8 個電子剛好填滿下面 4 個 → 逆磁',13,'#555')
save(f,'dsplit')

# 5 高低自旋 d6
f,ax=fig(5.0); H=5.0*10/5.2
def spinpanel(cx,title,sub,d,eg,t2g,un,col):
    T(ax,cx,H-.7,title,15,col,fontweight='bold'); T(ax,cx,H-1.3,sub,13,'#555')
    yt=H-5.6; ye=yt+d
    for k,e in enumerate(eg):
        x=cx-.55+k*1.1; ax.plot([x-.4,x+.4],[ye,ye],color=INK,lw=3); T(ax,x,ye+.32,e,16,RED)
    for k,e in enumerate(t2g):
        x=cx-1.1+k*1.1; ax.plot([x-.4,x+.4],[yt,yt],color=INK,lw=3); T(ax,x,yt+.32,e,16,RED)
    T(ax,cx+1.35,ye,'eg',13,INK,ha='left'); T(ax,cx+1.75,yt,'t2g',13,INK,ha='left')
    ax.annotate('',xy=(cx-1.9,ye),xytext=(cx-1.9,yt),arrowprops=dict(arrowstyle='<->',color=GOLD,lw=1.8)); T(ax,cx-2.2,(ye+yt)/2,'Δo',13,GOLD,ha='right' if False else 'center',fontweight='bold')
    T(ax,cx,yt-1.0,un,14,col,fontweight='bold')
spinpanel(2.6,'弱場：高自旋','[CoF₆]³⁻（Co³⁺ d⁶）',1.4,['↑','↑'],['↑↓','↑','↑'],'4 個未成對 → 順磁',RED)
spinpanel(7.5,'強場：低自旋','[Co(NH₃)₆]³⁺（Co³⁺ d⁶）',3.2,['',''],['↑↓','↑↓','↑↓'],'0 個未成對 → 逆磁',G)
ax.plot([5.05,5.05],[1.4,H-.4],color='#ddd',lw=1)
T(ax,5,.55,'Δo 小於配對能 → 往上跳；Δo 大於配對能 → 寧可配對',13,'#555')
save(f,'spin')

# 6 R/S 判斷步驟
f,ax=fig(7.2); H=7.2*10/5.2
def center(ax,cx,cy,groups,hmode):
    # groups: top, lowerright, lowerleft 依序，加上 H
    (t,tl),(r,rl),(l,ll)=groups
    line(ax,cx,cy,cx,cy+1.25); T(ax,cx,cy+1.6,t,15,INK); T(ax,cx-.55,cy+1.6,tl,13,RED,fontweight='bold')
    line(ax,cx,cy,cx+1.15,cy-.65); T(ax,cx+1.75,cy-.8,r,15,INK); T(ax,cx+1.75,cy-1.3,rl,13,RED,fontweight='bold')
    line(ax,cx,cy,cx-1.15,cy-.65); T(ax,cx-1.65,cy-.8,l,15,INK); T(ax,cx-1.65,cy-1.3,ll,13,RED,fontweight='bold')
    if hmode=='back': dash(ax,cx,cy,cx+.55,cy+.75); T(ax,cx+.8,cy+1.05,'H',14,GRAY); T(ax,cx+1.3,cy+1.05,'④',13,GRAY)
    else: wedge(ax,cx,cy,cx+.55,cy+.75,w=.2); T(ax,cx+.8,cy+1.05,'H',14,BLUE); T(ax,cx+1.3,cy+1.05,'④',13,BLUE)
    T(ax,cx,cy-.05,'C',14,INK,fontweight='bold',bbox=dict(boxstyle='circle,pad=.15',fc='white',ec='none'))
def turn(ax,cx,cy,cw=True,c=G):
    a=Arc((cx,cy),2.1,2.1,theta1=-150 if cw else 30,theta2=60 if cw else 240,color=c,lw=2.2)
    ax.add_patch(a)
    ang=np.radians(-150 if cw else 240); ex,ey=cx+1.05*np.cos(ang),cy+1.05*np.sin(ang)
    d=np.array([np.sin(ang),-np.cos(ang)])*(1 if cw else -1)
    ax.annotate('',xy=(ex+d[0]*.05,ey+d[1]*.05),xytext=(ex-d[0]*.35,ey-d[1]*.35),arrowprops=dict(arrowstyle='-|>',color=c,lw=2))
T(ax,5,H-.7,'判斷 R／S 的四步',16,G,fontweight='bold')
steps=['① 依原子序給四個基團排順位（同原子就往外一層比）','② 把第 ④ 順位（通常是 H）放在遠離你的方向','③ 看 ① → ② → ③：順時針 R、逆時針 S','④ H 朝向你時，看到的方向要反過來']
for k,t in enumerate(steps): T(ax,.5,H-1.5-k*.62,t,13.5,INK,ha='left')
y=H-5.2; T(ax,5,y+.1,'例：2-丁醇　OH ① > CH₂CH₃ ② > CH₃ ③ > H ④',14,BLUE)
cx,cy=2.7,y-2.2; center(ax,cx,cy,[('OH','①'),('CH₂CH₃','②'),('CH₃','③')],'back'); turn(ax,cx,cy-.1,True)
T(ax,cx,cy-2.1,'H 在後面：順時針',14); T(ax,cx,cy-2.7,'→ (R)-2-丁醇',15,G,fontweight='bold')
cx2=7.45; center(ax,cx2,cy,[('OH','①'),('CH₂CH₃','②'),('CH₃','③')],'front'); turn(ax,cx2,cy-.1,True,RED)
T(ax,cx2,cy-2.1,'H 朝向你：看起來順時針',14); T(ax,cx2,cy-2.7,'→ 反過來，是 (S)',15,RED,fontweight='bold')
T(ax,5,.45,'任意交換兩個基團 → R、S 互換',13,'#555')
save(f,'rs')

# 7 費雪投影＋酒石酸
f,ax=fig(9.6); H=9.6*10/5.2
T(ax,5,H-.7,'費雪投影：橫線朝向你、直線遠離你',15,G,fontweight='bold')
cx,cy=2.6,H-3.0   # 立體
dash(ax,cx,cy,cx,cy+1.1); dash(ax,cx,cy,cx,cy-1.1)
wedge(ax,cx,cy,cx-1.1,cy-.1,w=.2); wedge(ax,cx,cy,cx+1.1,cy-.1,w=.2)
T(ax,cx,cy+1.45,'b',15); T(ax,cx,cy-1.45,'d',15); T(ax,cx-1.45,cy-.1,'a',15); T(ax,cx+1.45,cy-.1,'c',15)
T(ax,cx,cy-2.15,'立體畫法（領結形）',13,'#555')
ax.annotate('',xy=(5.6,cy),xytext=(4.4,cy),arrowprops=dict(arrowstyle='-|>',color=GOLD,lw=2))
cx=7.4; line(ax,cx,cy-1.1,cx,cy+1.1); line(ax,cx-1.1,cy,cx+1.1,cy)
T(ax,cx,cy+1.45,'b',15); T(ax,cx,cy-1.45,'d',15); T(ax,cx-1.45,cy,'a',15); T(ax,cx+1.45,cy,'c',15)
T(ax,cx,cy-2.15,'費雪投影（交點是 C）',13,'#555')
rules=['H 在直線上：直接看 ① → ② → ③','H 在橫線上：看到的方向反過來','平面上轉 180° 不變；轉 90° 反轉']
for k,t in enumerate(rules): T(ax,.6,H-6.0-k*.6,'・'+t,14,INK,ha='left')
y=H-8.3; T(ax,5,y,'酒石酸 HOOC–CH(OH)–CH(OH)–COOH 的三個立體異構物',14,G,fontweight='bold')
def fis(cx,cy,o1,o2,lab,sub,col,mirror=False):
    top=cy+1.75; line(ax,cx,cy-1.75+.35,cx,top-.35)
    T(ax,cx,top,'COOH',13); T(ax,cx,cy-1.75,'COOH',13)
    for yy,o in [(cy+.6,o1),(cy-.6,o2)]:
        line(ax,cx-.75,yy,cx+.75,yy)
        T(ax,cx-1.2 if o=='L' else cx+1.2,yy,'HO' if o=='L' else 'OH',13,RED); T(ax,cx+1.05 if o=='L' else cx-1.05,yy,'H',13)
    if mirror: ax.plot([cx-1.6,cx+1.6],[cy,cy],ls=(0,(4,3)),color=GOLD,lw=1.6)
    T(ax,cx,cy-2.45,lab,13.5,col,fontweight='bold'); T(ax,cx,cy-3.0,sub,12.5,'#555')
yc=y-2.6
fis(1.75,yc,'R','L','(2R,3R)','右旋 (+)',BLUE); fis(5.0,yc,'L','R','(2S,3S)','左旋 (−)',BLUE); fis(8.25,yc,'R','R','(2R,3S) 內消旋','沒有旋光',RED,mirror=True)
T(ax,3.4,yc-3.65,'一對鏡像異構物',13.5,BLUE)
T(ax,8.25,yc-3.65,'金色虛線＝內部鏡面',12.5,GOLD)
T(ax,5,.45,'2 個對掌中心，但只有 3 個立體異構物',13,'#555')
save(f,'fischer')

# 8 環己烷椅式
f,ax=fig(6.4); H=6.4*10/5.2
T(ax,5,H-.7,'環己烷椅式：軸向（紅）與赤道（藍）',15,G,fontweight='bold')
th=np.radians(np.arange(6)*60); z=np.array([.28,-.28]*3)
X=np.cos(th); Y=np.sin(th)
def proj(x,y,zz,cx,cy,s=2.7): return cx+s*x, cy+s*(y*.32+zz*1.0)
cx,cy=5,H-3.9
P=[proj(X[i],Y[i],z[i],cx,cy) for i in range(6)]
order=sorted(range(6),key=lambda i:Y[i])  # 先畫後面的
for i in range(6):
    sgn=1 if z[i]>0 else -1
    a_=proj(X[i],Y[i],z[i]+sgn*.5,cx,cy); line(ax,*P[i],*a_,c=RED,lw=2.2)
    e_=proj(X[i]*1.5,Y[i]*1.5,z[i]-sgn*.16,cx,cy); line(ax,*P[i],*e_,c=BLUE,lw=2.2)
for i in range(6):
    j=(i+1)%6; line(ax,*P[i],*P[j],c=INK,lw=3)
for p_ in P: ax.add_patch(Circle(p_,.09,fc=INK,ec='none',zorder=5))
T(ax,5,H-7.6,'每個碳：一個軸向（上下直立）、一個赤道（往外伸）',14)
T(ax,5,H-8.2,'環翻轉時，軸向和赤道互換',14)
T(ax,5,H-9.1,'大基團放軸向會撞到同側兩個軸向 H（1,3-雙軸向作用）',13.5,RED)
T(ax,5,H-9.7,'→ 大基團偏好赤道',14,G,fontweight='bold')
save(f,'chair')
