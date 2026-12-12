import matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager as fm
from matplotlib.patches import Circle, FancyArrowPatch, FancyBboxPatch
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
def atom(ax,x,y,s,c=INK,fs=20): ax.text(x,y,s,ha='center',va='center',fontsize=fs,color=c)
def dots(ax,x,y,ang,c=INK,d=.33,sep=.14):
    a=np.radians(ang); px,py=x+d*np.cos(a),y+d*np.sin(a); ox,oy=-np.sin(a)*sep,np.cos(a)*sep
    ax.plot([px+ox,px-ox],[py+oy,py-oy],'o',ms=3.2,color=c)
def bond(ax,x1,x2,y,n=1,c=INK,w=1.8,g=.09):
    for k in range(n): o=(k-(n-1)/2)*g*2; ax.plot([x1,x2],[y+o,y+o],color=c,lw=w)
def chg(ax,x,y,s,c=RED): ax.text(x,y,s,ha='center',va='center',fontsize=14,color=c,fontweight='bold')

# 1 形式電荷 vs 氧化數
f,ax=fig(5.4); H=5.4*10/5.2
for row,(title,ya,lab,cols) in enumerate([('形式電荷：鍵結電子兩人平分',H-2.1,('A 分得 1 個','B 分得 1 個'),'split'),('氧化數：全部給電負度大的（假設 B）',H-6.3,('A 分得 0 個','B 分得 2 個'),'all')]):
    ax.text(5,ya+1.3,title,ha='center',fontsize=14,color=G,fontweight='bold')
    for x,c in [(2.6,BLUE),(7.4,RED)]: ax.add_patch(Circle((x,ya),.95,fc=c,alpha=.12,ec=c,lw=1.5))
    atom(ax,2.6,ya,'A'); atom(ax,7.4,ya,'B')
    if cols=='split':
        ax.plot([4.6],[ya],'o',ms=9,color=BLUE); ax.plot([5.4],[ya],'o',ms=9,color=RED)
        ax.annotate('',xy=(3.7,ya),xytext=(4.45,ya),arrowprops=dict(arrowstyle='->',color=BLUE,lw=2))
        ax.annotate('',xy=(6.3,ya),xytext=(5.55,ya),arrowprops=dict(arrowstyle='->',color=RED,lw=2))
    else:
        ax.plot([4.75,5.25],[ya,ya],'o',ms=9,color=RED)
        ax.annotate('',xy=(6.3,ya),xytext=(5.45,ya),arrowprops=dict(arrowstyle='->',color=RED,lw=2))
    ax.text(2.6,ya-1.45,lab[0],ha='center',fontsize=15,color=INK); ax.text(7.4,ya-1.45,lab[1],ha='center',fontsize=15,color=INK)
ax.text(5,.6,'孤對電子兩種算法都算自己的',ha='center',fontsize=15,color=GOLD)
save(f,'fc_ox')

# 2 NCO- 三個共振式
f,ax=fig(6.6); H=6.6*10/5.2
rows=[('①','N','C','O',(1,3),[(2,180),(2,90),(2,270)],[],[(2,0)],('−2','0','+1'),'N 帶 −2、O 帶 +1：最差',RED),
      ('②','N','C','O',(2,2),[(2,180),(2,90)],[],[(2,0),(2,90)],('−1','0','0'),'負電在 N：次佳',GOLD),
      ('③','N','C','O',(3,1),[(2,180)],[],[(2,0),(2,90),(2,270)],('0','0','−1'),'負電在最陰電性的 O：最佳',G)]
for i,(lab,a,b,c,(n1,n2),la,lb,lc,ch,txt,col) in enumerate(rows):
    y=H-1.6-i*3.95
    ax.text(.6,y,lab,fontsize=16,color=col,va='center')
    xs=[2.6,5,7.4]
    for x,s in zip(xs,[a,b,c]): atom(ax,x,y,s)
    bond(ax,2.95,4.65,y,n1); bond(ax,5.35,7.05,y,n2)
    for k,ang in la: dots(ax,xs[0],y,ang)
    for k,ang in lc: dots(ax,xs[2],y,ang)
    for x,s in zip(xs,ch):
        if s!='0': chg(ax,x+.35,y+.55,s)
    ax.text(5,y-1.25,'形式電荷 N '+ch[0]+'、C '+ch[1]+'、O '+ch[2],ha='center',fontsize=14.5,color=INK)
    ax.text(5,y-2.1,txt,ha='center',fontsize=15,color=col,fontweight='bold')
save(f,'nco')

# 3 八隅體例外
f,ax=fig(9.4); H=9.4*10/5.2
def panel(y,title,sub,col):
    ax.text(5,y+2.15,title,ha='center',fontsize=14,color=col,fontweight='bold'); ax.text(5,y-2.45,sub,ha='center',fontsize=14,color=INK)
# BF3
y=H-3.0; ax.add_patch(Circle((5,y),1.25,fc='none',ec=GOLD,ls='--',lw=1.3)); atom(ax,5,y,'B')
for ang in [90,210,330]:
    a=np.radians(ang); ax.plot([5+.32*np.cos(a),5+1.15*np.cos(a)],[y+.32*np.sin(a),y+1.15*np.sin(a)],color=INK,lw=1.8); atom(ax,5+1.55*np.cos(a),y+1.55*np.sin(a),'F',fs=17)
panel(y,'① 不足八隅：BF₃','B 周圍只有 3 對 = 6 個電子',GOLD)
# NO
y=H-8.9; atom(ax,4,y,'N'); atom(ax,6,y,'O'); bond(ax,4.35,5.65,y,2)
dots(ax,4,y,180); ax.plot([4],[y+.42],'o',ms=4.2,color=RED); dots(ax,6,y,0); dots(ax,6,y,90)
ax.text(3.3,y+.8,'單獨一個',fontsize=13,color=RED)
panel(y,'② 奇數電子：NO','5 + 6 = 11 個價電子，一定有一個落單',RED)
# SF6
y=H-14.9; ax.add_patch(Circle((5,y),1.25,fc='none',ec=BLUE,ls='--',lw=1.3)); atom(ax,5,y,'S')
for ang in [0,60,120,180,240,300]:
    a=np.radians(ang); ax.plot([5+.32*np.cos(a),5+1.15*np.cos(a)],[y+.32*np.sin(a),y+1.15*np.sin(a)],color=INK,lw=1.8); atom(ax,5+1.55*np.cos(a),y+1.55*np.sin(a),'F',fs=17)
panel(y,'③ 擴展八隅：SF₆','S 周圍 6 對 = 12 個電子（第 3 週期起才可以）',BLUE)
save(f,'octet')

# 4 晶格貢獻
f,ax=fig(5.2); H=5.2*10/5.2
ax.text(5,H-.9,'一個原子在晶格上的位置 → 算進這格的份數',ha='center',fontsize=13.5,color=G,fontweight='bold')
items=[('頂點','1/8','8 格共用'),('邊上','1/4','4 格共用'),('面上','1/2','2 格共用'),('體內','1','只屬這格')]
for i,(p,v,s) in enumerate(items):
    x=1.35+i*2.45; y=H-3.3; d=.85
    # small cube
    P=[(x-d,y-d),(x+d,y-d),(x+d,y+d),(x-d,y+d)]; o=.45
    Q=[(a+o,b+o) for a,b in P]
    for A,B in zip(P,P[1:]+P[:1]): ax.plot([A[0],B[0]],[A[1],B[1]],color='#999',lw=1.2)
    for A,B in zip(Q,Q[1:]+Q[:1]): ax.plot([A[0],B[0]],[A[1],B[1]],color='#bbb',lw=1)
    for A,B in zip(P,Q): ax.plot([A[0],B[0]],[A[1],B[1]],color='#bbb',lw=1)
    pos={'頂點':P[3],'邊上':((P[2][0]+P[3][0])/2,P[3][1]),'面上':(x+o/2,y+o/2),'體內':(x+o/2,y+o/2)}[p]
    c=G if p!='體內' else GOLD
    if p=='面上': ax.add_patch(plt.Polygon(P,fc=GOLDL,alpha=.25))
    ax.plot(*pos,'o',ms=13,color=c,mec='white')
    ax.text(x+.2,y-1.75,p,ha='center',fontsize=15,color=INK); ax.text(x+.2,y-2.55,v,ha='center',fontsize=19,color=RED,fontweight='bold'); ax.text(x+.2,y-3.25,s,ha='center',fontsize=12.5,color=GRAY)
ax.text(5,1.35,'104-23：A 在 8 頂點 + 6 面心 → 8×1/8 + 6×1/2 = 4',ha='center',fontsize=13,color=G); ax.text(5,.6,'B 4 個全在體內 → 4　　A : B = 4 : 4 → AB',ha='center',fontsize=13,color=G)
save(f,'cellcount')

# 5 孤對與鍵角
f,ax=fig(5.2); H=5.2*10/5.2
ax.text(5,H-.9,'110-18：鍵角由大到小',ha='center',fontsize=14,color=G,fontweight='bold')
data=[('O₃',117,'sp²，平面三角基準 120°',GOLD),('NH₃',107,'sp³，1 對孤對',G),('H₂O',104.5,'sp³，2 對孤對',G),('H₂S',92,'S 大、幾乎不混成',RED)]
for i,(m,a,why,c) in enumerate(data):
    y=H-2.3-i*1.8; w=(a-80)/40*5.2
    ax.add_patch(FancyBboxPatch((1.9,y-.38),w,.76,boxstyle='round,pad=0,rounding_size=.15',fc=c,alpha=.85,ec='none'))
    ax.text(1.6,y,m,ha='right',va='center',fontsize=15,color=INK); ax.text(2.05+w,y,f' {a}°',va='center',fontsize=13,color=INK)
    ax.text(1.95,y-.72,why,fontsize=13,color=GRAY,va='center')
ax.text(5,.45,'孤對電子比鍵結電子佔更多空間，把鍵往內擠',ha='center',fontsize=13.5,color=GOLD)
save(f,'angles')

# 6 沸點階梯（無機 + 有機）
f,ax=fig(8.3); H=8.3*10/5.2
def ladder(top,title,data,lo,hi):
    ax.text(5,top,title,ha='center',fontsize=14,color=G,fontweight='bold')
    for i,(m,bp,force,c) in enumerate(data):
        y=top-1.3-i*1.38; w=(bp-lo)/(hi-lo)*(2.6 if hi>400 else 4.0)+.25
        ax.add_patch(FancyBboxPatch((4.3,y-.33),w,.66,boxstyle='round,pad=0,rounding_size=.12',fc=c,alpha=.85,ec='none'))
        ax.text(4.1,y,m,ha='right',va='center',fontsize=13.5,color=INK); ax.text(4.4+w,y,(' 約 400°C 分解' if bp==400 else f' {bp}°C'),va='center',fontsize=11.5,color=INK)
        ax.text(4.1,y-.55,force,ha='right',va='center',fontsize=11.5,color=GRAY)
ladder(H-.8,'106-39 沸點：低 → 高',[('Ne',-246,'只有分散力・最輕',GRAY),('C₂H₆',-89,'分散力',GRAY),('CH₃OH',65,'氫鍵',BLUE),('KNO₃',400,'離子鍵',RED)],-260,420)
ladder(H-7.9,'108-44 沸點：低 → 高',[('HCOOCH₃ 甲酸甲酯',32,'無 O–H，不能互相氫鍵',GRAY),('CH₃CH₂CH₂OH 丙醇',97,'一個 O–H',BLUE),('CH₃COOH 乙酸',118,'兩分子成對氫鍵',BLUE),('CH₃CONH₂ 乙醯胺',221,'兩個 N–H + 強極性 C=O',RED)],0,230)
save(f,'bp')

# 7 玻恩–哈伯循環 NaCl
f,ax=fig(7.4); H=7.4*10/5.2
ax.text(5,H-.8,'玻恩–哈伯循環：NaCl 的晶格能（kJ/mol）',ha='center',fontsize=14.5,color=G,fontweight='bold')
lv={'base':3.2,'sub':5.0,'diss':6.6,'ion':11.6,'ea':9.0}
def lvl(x1,x2,y,lab,c=INK,side='r'):
    ax.plot([x1,x2],[y,y],color=c,lw=2.4)
    ax.text(x2+.15 if side=='r' else x1-.15,y,lab,va='center',ha='left' if side=='r' else 'right',fontsize=12.5,color=c)
def arr(x,y1,y2,lab,c,ly=None):
    ax.annotate('',xy=(x,y2),xytext=(x,y1),arrowprops=dict(arrowstyle='->',color=c,lw=2.2))
    ax.text(x+.18,(y1+y2)/2 if ly is None else ly,lab,va='center',fontsize=12,color=c,bbox=dict(fc='white',ec='none',pad=1))
lvl(.4,2.6,lv['base'],'Na(s) + ½Cl₂(g)')
lvl(.4,2.6,lv['sub'],'Na(g) + ½Cl₂(g)')
lvl(.4,2.6,lv['diss'],'Na(g) + Cl(g)')
lvl(.4,2.6,lv['ion'],'Na⁺(g) + e⁻ + Cl(g)')
lvl(.4,2.6,lv['ea'],'Na⁺(g) + Cl⁻(g)')
lvl(.4,2.6,1.0,'NaCl(s)',RED)
arr(.9,lv['base'],lv['sub'],'① 昇華 +108',BLUE)
arr(.9,lv['sub'],lv['diss'],'② ½ 解離 +122',BLUE)
arr(.9,lv['diss'],lv['ion'],'③ 游離能 +496',BLUE,ly=7.8)
arr(5.9,lv['ion'],lv['ea'],'④ 電子親和力 −349',G)
ax.plot([2.6,5.9],[lv['ion'],lv['ion']],color='#ccc',lw=1,ls=':')
ax.plot([2.6,7.3],[lv['ea'],lv['ea']],color='#ccc',lw=1,ls=':')
arr(7.3,lv['ea'],1.0,'⑤ 晶格形成 U = ?',RED)
ax.plot([2.6,7.3],[1.0,1.0],color='#ccc',lw=1,ls=':')
arr(4.3,lv['base'],1.0,'生成熱\n−411',GOLD)
ax.text(5,-.0+.25,'−411 = 108 + 122 + 496 − 349 + U　→　U = −788',ha='center',fontsize=12.5,color=G)
ax.set_ylim(-.2,H)
save(f,'bornhaber')

# 8 σ 與 π、混成
f,ax=fig(7.6); H=7.6*10/5.2
from matplotlib.patches import Ellipse
ax.text(5,H-.8,'σ 鍵：頭對頭重疊（沿鍵軸）',ha='center',fontsize=14,color=G,fontweight='bold')
y=H-2.6
ax.add_patch(Ellipse((3.6,y),2.6,1.2,fc=BLUE,alpha=.35,ec=BLUE)); ax.add_patch(Ellipse((6.4,y),2.6,1.2,fc=BLUE,alpha=.35,ec=BLUE))
ax.plot([1.5,8.5],[y,y],color=GRAY,lw=1,ls='--'); atom(ax,3.0,y,'C',fs=16); atom(ax,7.0,y,'C',fs=16)
ax.text(5,y-1.25,'重疊最多、最強；可以自由旋轉',ha='center',fontsize=13,color=INK)
ax.text(5,H-5.4,'π 鍵：肩並肩重疊（鍵軸上下）',ha='center',fontsize=14,color=GOLD,fontweight='bold')
y=H-7.4
for x in [3.6,6.4]:
    ax.add_patch(Ellipse((x,y+.85),.9,1.5,fc=GOLDL,alpha=.55,ec=GOLD)); ax.add_patch(Ellipse((x,y-.85),.9,1.5,fc=GOLDL,alpha=.55,ec=GOLD))
ax.plot([1.5,8.5],[y,y],color=GRAY,lw=1,ls='--'); ax.plot([3.6,6.4],[y,y],color=INK,lw=2); atom(ax,3.6,y,'C',fs=15); atom(ax,6.4,y,'C',fs=15)
ax.plot([3.85,6.15],[y+1.25,y+1.25],color=GOLD,lw=1.4,ls=':'); ax.plot([3.85,6.15],[y-1.25,y-1.25],color=GOLD,lw=1.4,ls=':')
ax.text(5,y-2.2,'重疊較少、較弱；一轉就斷 → 雙鍵不能旋轉（順反異構）',ha='center',fontsize=12.5,color=INK)
ax.text(5,1.6,'單鍵 = 1σ　雙鍵 = 1σ + 1π　參鍵 = 1σ + 2π',ha='center',fontsize=13.5,color=G,fontweight='bold')
ax.text(5,.7,'π 鍵一定要先有 σ 鍵才會形成',ha='center',fontsize=12.5,color=GRAY)
save(f,'sigmapi')

# 9 相圖：水與 CO2
f,ax0=fig(9.6); ax0.axis('off'); H=9.6*10/5.2
ax0.text(5,H-.7,'相圖（示意，不按比例）',ha='center',fontsize=14.5,color=G,fontweight='bold')
def phase(rect,title,neg,tp,cp,one_atm_note,tlabel,clabel):
    a=f.add_axes(rect); a.set_xlim(0,10); a.set_ylim(0,10)
    for s in ['top','right']: a.spines[s].set_visible(False)
    a.set_xticks([]); a.set_yticks([]); a.set_xlabel('溫度 →',fontsize=13); a.set_ylabel('壓力 →',fontsize=13)
    t=np.linspace(.3,tp[0],50); a.plot(t,tp[1]*np.exp((t-tp[0])*.55),color=BLUE,lw=2.4)
    t=np.linspace(tp[0],cp[0],50); a.plot(t,tp[1]+(cp[1]-tp[1])*((t-tp[0])/(cp[0]-tp[0]))**1.6,color=RED,lw=2.4)
    x2=tp[0]-0.9 if neg else tp[0]+1.3; a.plot([tp[0],x2],[tp[1],9.6],color=G,lw=2.4)
    a.plot(*tp,'o',color=GOLD,ms=9); a.plot(*cp,'o',color=GOLD,ms=9)
    a.text(tp[0]+.25,tp[1]-.75,tlabel,fontsize=12,color=GOLD); a.text(cp[0]-1.4,cp[1]+.45,clabel,fontsize=12,color=GOLD)
    a.text(1.0,7.5,'固',fontsize=18,color=INK); a.text(tp[0]+1.6,7.2,'液',fontsize=18,color=INK); a.text(7.6,1.6,'氣',fontsize=18,color=INK)
    a.set_title(title,fontsize=14,color=G,pad=6)
    if one_atm_note:
        y=one_atm_note; a.axhline(y,color=GRAY,ls='--',lw=1); a.text(9.9,y+.2,'1 atm',ha='right',fontsize=11,color=GRAY)
phase([.13,.53,.82,.38],'水：固液線往左傾（加壓使冰融化）',True,(3.0,1.2),(8.3,8.2),3.0,'三相點 0.01 °C','臨界點 374 °C')
phase([.13,.06,.82,.38],'CO₂：1 atm 在三相點下方 → 直接昇華',False,(3.6,4.2),(8.0,8.6),2.2,'三相點 5.1 atm','臨界點 31 °C')
save(f,'phase')
