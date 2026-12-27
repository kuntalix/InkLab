"""Bounded safe previews of basic Python values."""
from itertools import islice
def safe_value(value,depth=0):
    t=type(value)
    if t in (int,float,bool,type(None),complex):
        try:return str(value)[:200]
        except ValueError:return '<large number>'
    if t is str:return repr(value[:200])
    if t in (list,tuple,set,frozenset) and depth<2:
        return t.__name__+'('+', '.join(safe_value(x,depth+1) for x in islice(value,12))+(' …' if len(value)>12 else '')+')'
    if t is dict and depth<2:
        return '{'+', '.join(safe_value(k,depth+1)+': '+safe_value(v,depth+1) for k,v in islice(value.items(),12))+(' …' if len(value)>12 else '')+'}'
    return '<'+t.__name__+'>'
def variables(namespace):
    return [{'name':k,'type':type(v).__name__,'value':safe_value(v)} for k,v in list(namespace.items())[:80] if not k.startswith('__')]
