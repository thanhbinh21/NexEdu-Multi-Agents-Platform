"""Build editable UML source; export SVG from that same source, offline."""
from pathlib import Path
import xml.etree.ElementTree as E
from html import escape
import math

HERE = Path(__file__).resolve().parent
W, H = 1800, 2180
doc = E.Element('mxfile', host='app.diagrams.net')
page = E.SubElement(doc, 'diagram', id='nexedu-overview', name='Use case tổng quan NexEdu')
model = E.SubElement(page, 'mxGraphModel', page='1', grid='0', pageWidth=str(W), pageHeight=str(H), background='#ffffff')
root = E.SubElement(model, 'root')
E.SubElement(root, 'mxCell', id='0')
E.SubElement(root, 'mxCell', id='1', parent='0')
base = 'fontFamily=Times New Roman;fontSize=20;fontColor=#000000;strokeColor=#333333;strokeWidth=1.2;whiteSpace=wrap;html=1;'

def vertex(key, label, x, y, w, h, style, parent='1'):
    cell = E.SubElement(root, 'mxCell', id=key, value=label, style=base+style, vertex='1', parent=parent)
    E.SubElement(cell, 'mxGeometry', x=str(x), y=str(y), width=str(w), height=str(h), **{'as':'geometry'})
    return key

vertex('system', '', 200, 35, 1400, 2020, 'rounded=0;fillColor=#ffffff;container=1;pointerEvents=0;')
vertex('title', 'HỆ THỐNG HỌC TẬP CÔNG NGHỆ NEXEDU', 230, 55, 1340, 40, 'text;strokeColor=none;fillColor=none;fontStyle=1;fontSize=26;')

def uc(key, label, x, y, w=280, h=82):
    return vertex(key, label, x-200, y-35, w, h, 'ellipse;fillColor=#ffffff;', 'system')

def actor(key, label, x, y):
    vertex(key, '', x, y, 48, 90, 'shape=umlActor;fillColor=#ffffff;')
    vertex(key+'-label', label, x-55, y+98, 158, 60, 'text;strokeColor=none;fillColor=none;fontSize=22;')

actor('learner', 'Learner\n(Người học)', 65, 1090)
actor('admin', 'Admin\n(Quản trị viên)', 1687, 440)
actor('creator', 'Creator\n(Người tạo\nnội dung)', 1687, 1630)

groups = [
 ('learner',280,150,155,[
  ('explore','Khám phá roadmap,\nnội dung và lộ trình'),
  ('progress','Cập nhật tiến độ\nhọc roadmap'),
  ('personal','Tạo và tùy chỉnh\nMy Roadmap'),
  ('enroll','Đăng ký học\nnội dung miễn phí'),
  ('buy','Mua nội dung /\nlộ trình Creator'),
  ('learn','Học video, bài viết\nvà tài liệu'),
  ('practice','Làm bài thực hành\ntự kiểm tra'),
  ('qa','Gửi và theo dõi\ncâu hỏi bài học'),
  ('companion','Trao đổi với\ntrợ lý học tập AI'),
  ('research','Nghiên cứu công nghệ\nvới Research Advisor'),
  ('orders','Xem lịch sử\nđơn hàng'),
  ('profile','Cập nhật hồ sơ\nvà tài khoản')]),
 ('admin',1240,150,105,[
  ('users','Quản lý người dùng'),
  ('applications','Duyệt đăng ký\nCreator'),
  ('canonical','Biên tập và xuất bản\nroadmap, kiến thức'),
  ('moderation','Kiểm duyệt\nnội dung Creator'),
  ('admin-orders','Quản lý đơn hàng\nvà giao dịch'),
  ('finance','Theo dõi doanh thu\nvà chi trả'),
  ('support','Xử lý yêu cầu hỗ trợ\nvà báo cáo vi phạm'),
  ('ai-admin','Quản lý cấu hình AI\nvà nhật ký hệ thống')]),
 ('creator',1240,1150,110,[
  ('author','Tạo và chỉnh sửa\nnội dung học tập'),
  ('media','Quản lý video,\ntài liệu và phụ đề'),
  ('publish','Gửi duyệt / xuất bản\nnội dung theo quyền'),
  ('paths','Tạo và quản lý\nlộ trình Creator'),
  ('answer','Trả lời câu hỏi\nvà quản lý FAQ'),
  ('analytics','Theo dõi người học\nvà hoạt động học'),
  ('creator-orders','Theo dõi đơn hàng\nvà doanh thu'),
  ('payout','Quản lý thu nhập\nvà yêu cầu rút tiền')])]

edges=[]
def edge(key, source, target, label='', kind='assoc', points=(), label_x=0, label_y=0, ports=None):
    attrs = {'id':key,'source':source,'target':target,'parent':'1','edge':'1','value':label}
    style=base+'rounded=0;endArrow=none;fontSize=16;'
    if kind != 'assoc':
        style += 'dashed=1;endArrow=open;endFill=0;labelBackgroundColor=#ffffff;'
    else:
        side='1' if source == 'learner' else '0'
        entry='0' if side=='1' else '1'
        style += f'exitX={side};exitY=0.45;entryX={entry};entryY=0.5;'
    if ports:
        style += ';'.join(f'{name}={v}' for name,v in zip(('exitX','exitY','entryX','entryY'),ports))+';'
    attrs['style']=style
    cell=E.SubElement(root,'mxCell',**attrs)
    g=E.SubElement(cell,'mxGeometry',relative='1',x=str(label_x),y=str(label_y),**{'as':'geometry'})
    if points:
        route=E.SubElement(g,'Array',**{'as':'points'})
        for x,y in points:
            E.SubElement(route,'mxPoint',x=str(x),y=str(y))
    edges.append(key)

for owner,x,start,step,items in groups:
    for i,(key,label) in enumerate(items):
        uc(key,label,x,start+i*step)
        edge('assoc-'+key,owner,key)

uc('login','ĐĂNG NHẬP',760,985,300,100)
uc('identity','Xác thực danh tính',760,800,300)
uc('access','Kiểm tra phiên\nvà quyền truy cập',760,1170,300,100)
edge('include-identity','login','identity','«include»','include')
edge('extend-login','login','access','«extend»\n[chưa có phiên hợp lệ]','extend')
# Login is the shared visual axis. Actor links use the gaps between role rows.
edge('actor-login-learner','learner','login',points=((170,1065),(720,1065)),ports=(1,.15,0,.6))
edge('actor-login-admin','admin','login',points=((1615,480),(1615,1035),(1100,1035)),ports=(0,.45,1,.5))
edge('actor-login-creator','creator','login',points=((1620,1670),(1620,1110),(1100,1110)),ports=(0,.45,1,.85))
# Public discovery is intentionally excluded from protected-session behavior.
for owner,_,_,_,items in groups:
    protected=[key for key,_ in items if key!='explore']
    for i,key in enumerate(protected):
        # Separate target ports keep arrows visible on the central ellipse.
        y=.12+.76*(i+1)/(len(protected)+1)
        ports=(1,.5,0,y) if owner=='learner' else (0,.5,1,y)
        edge('auth-'+key,key,'access','«include»','include',label_x=-.68,ports=ports)

uc('payment','Thanh toán',760,550,300)
edge('include-payment','buy','payment','«include»','include',label_x=.2)
uc('roadmap-proposal','Tạo roadmap từ\nđề xuất AI',760,1460,300)
edge('extend-roadmap','roadmap-proposal','companion','«extend»\n[yêu cầu tạo roadmap]','extend',label_x=-.3)
uc('confirm','Xác nhận đề xuất\ntrước khi lưu',760,1645,300)
edge('include-confirm','roadmap-proposal','confirm','«include»','include')
uc('download','Tải báo cáo nghiên cứu',760,1830,300)
edge('extend-download','download','research','«extend»\n[báo cáo đã sẵn sàng]','extend',label_x=-.2)

vertex('auth-note','Phiên hợp lệ được tái sử dụng. Thiếu quyền bị từ chối; không yêu cầu đăng nhập lại ở mỗi chức năng.',230,2000,1340,40,'text;strokeColor=none;fillColor=none;fontSize=18;')
vertex('legend','Đường liền: tương tác.   «include»: hành vi bắt buộc.   «extend»: hành vi bổ sung khi điều kiện [ ] thỏa mãn.',200,2080,1400,35,'text;strokeColor=none;fillColor=none;fontSize=18;')
vertex('caption','BIỂU ĐỒ USE CASE TỔNG QUAN — LEARNER, ADMIN, CREATOR',200,2125,1400,35,'text;strokeColor=none;fillColor=none;fontSize=21;fontStyle=1;')
E.indent(doc)
source=HERE/'nexedu-usecase.drawio'
E.ElementTree(doc).write(source,encoding='utf-8',xml_declaration=True)

# Interpret the saved native source, so labels and geometry have one authority.
parsed=E.parse(source)
cells={c.get('id'):c for c in parsed.iter('mxCell')}
def geometry(c):
    g=c.find('mxGeometry')
    x,y,w,h=[float(g.get(k,'0')) for k in ('x','y','width','height')]
    if c.get('parent') not in ('0','1',None):
        px,py,_,_=geometry(cells[c.get('parent')]); x+=px; y+=py
    return x,y,w,h
def text_svg(x,y,label,size=20,bold=False):
    lines=label.split('\n'); initial=y-(len(lines)-1)*size*.58
    weight='bold' if bold else 'normal'
    return '<text text-anchor="middle" font-family="Times New Roman" font-size="%s" font-weight="%s">%s</text>'%(size,weight,''.join(f'<tspan x="{x}" y="{initial+i*size*1.16}">{escape(line)}</tspan>' for i,line in enumerate(lines)))
svg=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">', '<rect width="100%" height="100%" fill="white"/>','<defs><marker id="open" markerWidth="12" markerHeight="12" refX="11" refY="6" orient="auto"><path d="M1 1 L11 6 L1 11" fill="none" stroke="#333" stroke-width="1"/></marker></defs>']
svg.append('<rect x="200" y="35" width="1400" height="2020" fill="none" stroke="#333" stroke-width="1.2"/>')
for c in cells.values():
    if c.get('edge')!='1': continue
    s,t=cells[c.get('source')],cells[c.get('target')]
    sx,sy,sw,sh=geometry(s); tx,ty,tw,th=geometry(t)
    style=dict(p.split('=',1) for p in c.get('style','').split(';') if '=' in p)
    assoc=style.get('endArrow')=='none'
    points=[(float(p.get('x')),float(p.get('y'))) for p in c.findall('./mxGeometry/Array/mxPoint')]
    if 'exitX' in style:
        ax=sx+sw*float(style['exitX']); ay=sy+sh*float(style['exitY'])
        bx=tx+tw*float(style['entryX']); by=ty+th*float(style['entryY'])
        # Intersection on ellipse, matching mxGraph perimeter projection.
        if 'ellipse;' in s.get('style',''):
            dx,dy=ax-(sx+sw/2),ay-(sy+sh/2)
            k=1/math.sqrt((dx/(sw/2))**2+(dy/(sh/2))**2)
            ax,ay=sx+sw/2+dx*k,sy+sh/2+dy*k
        if 'ellipse;' in t.get('style',''):
            dx,dy=bx-(tx+tw/2),by-(ty+th/2)
            k=1/math.sqrt((dx/(tw/2))**2+(dy/(th/2))**2)
            bx,by=tx+tw/2+dx*k,ty+th/2+dy*k
    else:
        scx,scy=sx+sw/2,sy+sh/2; tcx,tcy=tx+tw/2,ty+th/2
        dx,dy=tcx-scx,tcy-scy
        k=1/math.sqrt((dx/(sw/2))**2+(dy/(sh/2))**2)
        q=1/math.sqrt((dx/(tw/2))**2+(dy/(th/2))**2)
        ax,ay=scx+dx*k,scy+dy*k; bx,by=tcx-dx*q,tcy-dy*q
    extra='' if assoc else ' stroke-dasharray="7 5" marker-end="url(#open)"'
    route=[(ax,ay),*points,(bx,by)]
    d='M'+' L'.join(f'{x} {y}' for x,y in route)
    color='#888' if c.get('id').startswith('auth-') else '#444'
    svg.append(f'<path d="{d}" fill="none" stroke="{color}" stroke-width="1.05"{extra}/>')
    if c.get('value'):
        frac=(float(c.find('mxGeometry').get('x','0'))+1)/2
        mx,my=ax+(bx-ax)*frac,ay+(by-ay)*frac
        label=c.get('value'); lines=label.split('\n')
        box_w=max(len(line) for line in lines)*8.4+10
        box_h=len(lines)*19
        svg.append(f'<rect x="{mx-box_w/2}" y="{my-box_h/2-3}" width="{box_w}" height="{box_h}" fill="white"/>')
        svg.append(text_svg(mx,my+5,label,16))
for c in cells.values():
    if c.get('vertex')!='1' or c.get('id')=='system': continue
    x,y,w,h=geometry(c); st=c.get('style',''); label=c.get('value','')
    if 'ellipse;' in st:
        svg.append(f'<ellipse cx="{x+w/2}" cy="{y+h/2}" rx="{w/2}" ry="{h/2}" fill="white" stroke="#333" stroke-width="1.2"/>')
    elif 'shape=umlActor' in st:
        cx=x+w/2
        svg.append(f'<g fill="white" stroke="#222" stroke-width="1.6"><ellipse cx="{cx}" cy="{y+12}" rx="11" ry="12"/><path d="M{cx} {y+24} V{y+57} M{x} {y+37} H{x+w} M{cx} {y+57} L{x+3} {y+h} M{cx} {y+57} L{x+w-3} {y+h}" fill="none"/></g>')
    if label:
        size=20
        for entry in st.split(';'):
            if entry.startswith('fontSize='): size=int(entry.split('=')[1])
        svg.append(text_svg(x+w/2,y+h/2+size*.34,label,size,'fontStyle=1' in st))
svg.append('</svg>')
(HERE/'nexedu-usecase.svg').write_text('\n'.join(svg),encoding='utf-8')
print(f'Built {sum("ellipse;" in c.get("style","") for c in cells.values())} use cases, {len(edges)} relationships; {W} x {H}.')
