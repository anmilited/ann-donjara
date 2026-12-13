"""Private playtest server. Rooms live in RAM until the process exits."""
import hashlib
import re
from pathlib import Path
from aiohttp import web

rooms = {}
root = Path(__file__).parent
routes = web.RouteTableDef()


@routes.post('/cafe')
async def cafe(request):
    token = request.headers['X-Cafe']
    uid = hashlib.sha256(token.encode()).hexdigest()[:24]
    code, path, op, value = await request.json()
    if not re.fullmatch('[0-9a-f]{16}', code):
        raise web.HTTPBadRequest()
    if op == 'create':
        if code in rooms:
            raise web.HTTPConflict()
        rooms[code] = dict(meta={**value['meta'], 'host': uid},
                           members={uid: value['members'][uid]}, commands={}, private={})
    room = rooms.get(code)
    if not room:
        raise web.HTTPNotFound()
    host = room['meta']['host'] == uid
    if op == 'publish' and host:
        room['public'] = value['public']
        room['secret'] = value['secret']
        room['private'] = {k[8:]: v for k,v in value.items() if k.startswith('private/')}
    elif path == 'members/'+uid and op == 'set':
        if value is None:
            room['members'].pop(uid, None)
        elif uid not in room['members']:
            count = sum(not m['spectator'] for m in room['members'].values())
            room['members'][uid] = dict(name=str(value['name'])[:20],
                spectator='public' in room or count >= room['meta']['settings']['size'])
    elif path == 'commands/'+uid and op == 'update' and uid in room['members']:
        room['commands'].setdefault(uid, {}).update(value)
    data = {k: room.get(k) for k in ('meta','members','public')}
    if host:
        data.update(secret=room.get('secret'), commands=room['commands'])
    data['private'] = {uid:room['private'].get(uid)}
    return web.json_response(data, headers={'Cache-Control':'no-store'})


@routes.get('/{file:.*}')
async def static(request):
    name = request.match_info['file'] or 'index.html'
    if not re.fullmatch(r'[\w-]+\.(js|html|mjs|css|webp|svg|png)',name):
        raise web.HTTPNotFound()
    if not (root/name).is_file():
        raise web.HTTPNotFound()
    return web.FileResponse(root/name)


app = web.Application()
app.add_routes(routes)
web.run_app(app,host='127.0.0.1',port=3031)
