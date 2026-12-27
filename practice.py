"""Local practice library and source link validation (no external scraping)."""
import datetime, re
from urllib.parse import urlsplit
A=None

def init(app,advanced=None):
    global A
    A=app

def today():return datetime.date.today().isoformat()
def normalize_url(url):
    try:u=urlsplit(str(url).strip())
    except ValueError:raise ValueError('Enter a valid LeetCode problem URL')
    if u.scheme!='https' or u.hostname not in ('leetcode.com','www.leetcode.com') or u.username or u.password or u.port not in (None,443):
        raise ValueError('Use an HTTPS leetcode.com/problems/... link')
    m=re.match(r'^/problems/([a-z0-9-]+)(?:/.*)?$',u.path)
    if not m or len(m[1])>180:raise ValueError('Use a LeetCode problem link, not a problem list')
    slug=m[1];return {'url':'https://leetcode.com/problems/'+slug+'/','slug':slug,'title':' '.join(w.capitalize() for w in slug.split('-') if w)}


def library():
    with A.LOCK:
        problems=[]
        for item in A.listing():
            try:book=A.read(item['id'])
            except (ValueError,OSError):continue
            for c in book['cells']:
                if not isinstance(c,dict) or c.get('type')!='problem':continue
                problems.append({'bookId':book['id'],'bookTitle':book['title'],'cellId':c['id'],'title':str(c.get('title','Problem')),
                                 'slug':str(c.get('slug','')),'url':str(c.get('url','')),'difficulty':str(c.get('difficulty','Unknown')),
                                 'status':str(c.get('status','To do')),'reviewDate':str(c.get('reviewDate',''))})
        problems.sort(key=lambda p:(p['reviewDate'] or '9999',p['title'].casefold()))
        return {'problems':problems,'date':today()}

def dispatch(path,d):
    if path=='/api/practice-library':return library()
    if path=='/api/problem-link':return normalize_url(d.get('url',''))
    return None
