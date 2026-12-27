"""Small cross-notebook planner index. Notebook JSON is the only source of truth."""
import datetime
import re

_CACHE = {}


def _date(value):
    if isinstance(value, str) and re.fullmatch(r'\d{4}-\d{2}-\d{2}', value):
        try:
            return datetime.date.fromisoformat(value).isoformat()
        except ValueError:
            pass
    return ''


def summarize(nb):
    tasks, problems, due = [], [], []
    for key, dest in [('tasks', tasks), ('cells', problems), ('cards', due)]:
        items = nb.get(key)
        if not isinstance(items, list):
            continue
        for item in items:
            if not isinstance(item, dict) or not isinstance(item.get('id'), str):
                continue
            if key == 'tasks' and isinstance(item.get('text'), str):
                tasks.append(dict(id=item['id'], text=item['text'][:500], done=bool(item.get('done')),
                                  kind=str(item.get('kind') or 'Study')[:30], due=_date(item.get('due')),
                                  priority=bool(item.get('priority'))))
            elif key == 'cells' and item.get('type') == 'problem' and _date(item.get('reviewDate')):
                problems.append(dict(id=item['id'], text=str(item.get('title') or 'Practice')[:180],
                                     due=item['reviewDate'], kind='Practice', done=False))
            elif key == 'cards' and isinstance(item.get('front'), str) and isinstance(item.get('back'), str):
                due.append(_date(item.get('due')))
    return dict(tasks=tasks, problems=problems, due=due)


def overview(app):
    with app.LOCK:
        rows = app.listing()
        paths = set(app.NOTEBOOK_PATHS.values())
        for path in set(_CACHE) - paths:
            del _CACHE[path]
        result, skipped = [], []
        for row in rows:
            key = row['id']
            try:
                path = app.NOTEBOOK_PATHS[key]
                sig = app.file_signature(path)
                entry = _CACHE.get(path)
                if entry is None or sig != entry[0]:
                    entry = (sig, summarize(app.read(key)))
                    if sig == app.file_signature(path):
                        _CACHE[path] = entry
                result.append(dict(id=key, title=row['title'], folder=row['folder'], **entry[1]))
            except (OSError, ValueError, KeyError, TypeError):
                skipped.append(row['title'])
        return dict(notebooks=result, skipped=skipped)


def commit(app, nb):
    """Serialize writes from the editor, returning only changed metadata."""
    if not isinstance(nb, dict):
        raise ValueError('Invalid notebook')
    with app.LOCK:
        uid = app.validate_id(nb.get('id'))
        path = app.find_notebook(uid)
        if path is not None:
            current = app.notebook_metadata(path)
            if str(nb.get('updated', '')) != current['updated']:
                raise ValueError('This notebook changed on disk. Download your edits before reopening it.')
        saved = app.save(nb)
        path = app.NOTEBOOK_PATHS[uid]
        return dict(id=uid, title=saved['title'], folder=saved['folder'], updated=saved['updated'],
                    path=str(path), filename=path.name, count=len(saved['cells']),
                    external=not app.explorer.inside(path))
