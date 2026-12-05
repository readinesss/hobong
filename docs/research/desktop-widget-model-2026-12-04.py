from itertools import product

PANELS = ('status','today','growth','wallet','career','lifetime','leave','upcoming')

def restore(rect, area, dpi):
    x,y,w,h = rect
    l,t,r,b = area
    w = min(r-l, max(round(160*dpi), round(w*dpi)))
    h = min(b-t, max(round(80*dpi), round(h*dpi)))
    return max(l,min(x,r-w)), max(t,min(y,b-h)), w,h

areas = [(0,0,1920,1040),(-1920,0,0,1040),(0,-1440,2560,0),(0,0,640,440)]
positions = [-3000,-100,0,120,4000]
sizes = [1,80,320,900,5000]
count = 0
for area,dpi,x,y,w,h in product(areas,[1,1.25,1.5,2],positions,positions,sizes,sizes):
    X,Y,W,H = restore((x,y,w,h),area,dpi)
    l,t,r,b = area
    assert l <= X < X+W <= r and t <= Y < Y+H <= b
    count += 1
print('bounds',count)

def decide(role, command, expected, actual, allowed, write_ok):
    if role != 'main' or not allowed or command not in ('edit','import','reset'):
        return 'denied',actual
    if expected != actual:
        return 'conflict',actual
    if not write_ok:
        return 'unsaved',actual
    return 'saved',actual+1

count=0
for role,cmd,expected,actual,allowed,write_ok in product(('main','widget','foreign'),('edit','import','reset','shell'),range(4),range(4),(False,True),(False,True)):
    result,next_rev=decide(role,cmd,expected,actual,allowed,write_ok)
    may_save=role=='main' and cmd in ('edit','import','reset') and expected==actual and allowed and write_ok
    assert (result=='saved')==may_save and next_rev==actual+int(may_save)
    count+=1
print('commands',count)

# Same-revision competing commits: at most one succeeds, even if the other retries with stale revision.
count=0
for start,first,second in product(range(5),('edit','import','reset'),('edit','import','reset')):
    a,rev=decide('main',first,start,start,True,True)
    b,rev2=decide('main',second,start,rev,True,True)
    assert (a,b,rev2)==('saved','conflict',start+1)
    count+=1
print('competing writes',count)

# Scores are declared policy assumptions, not benchmarks.
weights=(25,25,20,15,15)
options={'Tauri':(5,3,4,5,4),'Electron':(2,5,4,5,4),'Native':(4,5,4,2,3)}
print('weighted scores', {k:sum(w*s for w,s in zip(weights,v))/100 for k,v in options.items()})
for shift in (0,5,10,15,20):
    ws=(25-shift,25+shift,20,15,15)
    print('shift',shift,{k:sum(w*s for w,s in zip(ws,v))/100 for k,v in options.items()})
