// Editor transactions are owned by the LuCI session and published by one rename.
const editor_writes = {};
let editor_serial = 0;
const editor_expiry = 300;
const editor_stage = "/etc/nikkic/.editor-staging";

function editor_target(path) {
    if (type(path) != 'string' || index(path, '\0') >= 0)
        return null;
    if (path == '/etc/nikkic/run/config.yaml') {
        const target = realpath(path);
        if (target == path && lstat(path)?.type == 'file') return target;
        return target && match(target, /^\/etc\/nikkic\/run\/\.profiles\/profile\.[A-Za-z0-9]+\/config\.yaml$/)
            && lstat(target)?.type == 'file' ? target : null;
    }
    if (path != '/etc/nikkic/mixin.yaml' &&
        !match(path, /^\/etc\/nikkic\/(profiles|subscriptions)\/[^/]+\.(yaml|yml)$/) &&
        !match(path, /^\/etc\/nikkic\/run\/core\/providers\/(rule|proxy)\/[^/]+$/))
        return null;
    const dir = dirname(path);
    const name = basename(path);
    if (name == '.' || name == '..' || match(name, /^\.nikkic-edit-/) || realpath(dir) != dir)
        return null;
    const st = lstat(path);
    return !st || st.type == 'file' ? path : null;
}

function discard_editor_write(id) {
    const edit = editor_writes[id];
    unlink(edit.temp);
    delete editor_writes[id];
}

function apply_editor_write(args, sid) {
    const now = time();
    for (let id in keys(editor_writes))
        if (editor_writes[id].expires <= now) discard_editor_write(id);

    if (args.op == 'begin') {
        const target = editor_target(args.path);
        if (!target) return { ok: false };
        mkdir(editor_stage, 0700);
        if (lstat(editor_stage)?.type != 'directory' || realpath(editor_stage) != editor_stage)
            return { ok: false };
        for (let name in lsdir(editor_stage, /^\.nikkic-edit-[0-9]+-[0-9]+$/) || []) {
            const stale = editor_stage + '/' + name;
            const st = lstat(stale);
            if (st?.type == 'file' && st.mtime <= now - editor_expiry)
                unlink(stale);
        }
        const id = sprintf('%d-%d', now, ++editor_serial);
        const temp = editor_stage + '/.nikkic-edit-' + id;
        const file = open(temp, 'wx', 0600);
        if (!file) return { ok: false };
        file.close();
        editor_writes[id] = { sid, target, temp, path: args.path, expires: now + editor_expiry, offset: 0 };
        return { ok: true, id };
    }

    const id = args.id;
    if (type(id) != 'string' || !match(id, /^[0-9]+-[0-9]+$/))
        return { ok: false };
    const edit = editor_writes[id];
    if (edit?.sid != sid) return { ok: false };
    if (args.op == 'abort') {
        discard_editor_write(id);
        return { ok: true };
    }
    if (args.op == 'append' && args.offset === edit.offset && type(args.data) == 'string') {
        const size = length(args.data);
        const staged = lstat(edit.temp);
        const file = size > 0 && staged?.type == 'file' && staged.size == edit.offset ? open(edit.temp, 'a') : null;
        if (file) {
            const written = file.write(args.data);
            file.close();
            if (written == size && lstat(edit.temp)?.size == edit.offset + size) {
                edit.offset += size;
                edit.expires = now + editor_expiry;
                return { ok: true };
            }
        }
    } else if (args.op == 'commit' && args.offset === edit.offset) {
        const staged = lstat(edit.temp);
        const previous = lstat(edit.target);
        if (staged?.type == 'file' && staged.size == edit.offset &&
            editor_target(edit.path) == edit.target &&
            (!previous || (chown(edit.temp, previous.uid, previous.gid) && chmod(edit.temp, previous.mode & 0777)))) {
            const ok = edit.path == '/etc/nikkic/run/config.yaml'
                ? system(['/etc/nikkic/scripts/commit-editor-profile.sh', edit.temp, edit.target]) == 0
                : rename(edit.temp, edit.target);
            if (ok) {
                delete editor_writes[id];
                return { ok: true };
            }
        }
    }
    discard_editor_write(id);
    return { ok: false };
}

function editor_write(req) {
    const args = req.args;
    const sid = args?.ubus_rpc_session;
    if (type(sid) != 'string' || !match(sid, /^[a-f0-9]{32}$/))
        return { ok: false };

    if (args.op != 'begin' && args.op != 'commit')
        return apply_editor_write(args, sid);

    const edit = editor_writes[args.id];
    const path = args.op == 'begin' ? args.path : (edit?.sid == sid ? edit.path : null);
    if (type(path) != 'string' || !editor_target(path))
        return { ok: false };

    // The same rpcd process serves session.access, so let its event loop dispatch it.
    const bus = connect();
    return bus?.defer('session', 'access', {
        ubus_rpc_session: sid, scope: 'file', object: path, function: 'write'
    }, function(status, response) {
        if (status == 0 && response?.access) {
            req.reply(apply_editor_write(args, sid));
        } else {
            if (args.op == 'commit' && editor_writes[args.id]?.sid == sid)
                discard_editor_write(args.id);
            req.reply({ ok: false });
        }
    }) ?? { ok: false };
}
