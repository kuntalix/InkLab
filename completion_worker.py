"""Optional Jedi completions using the notebook's selected Python interpreter."""
import json, sys
try:
    import jedi
    request=json.load(sys.stdin)
    script=jedi.Script(code=request['code'])
    result=[]
    for x in script.complete(line=request['line'],column=request['column'])[:30]:
        try: detail=(x.description or x.type)[:250]
        except Exception:detail=x.type
        result.append({'label':x.name,'detail':detail,'kind':x.type})
    print(json.dumps(result))
except Exception:
    print('[]')
