'use strict';
'require view';
'require uci';
'require fs';
'require tools.nikkic as nikkic';
'require tools.nikkic-ui as ui';

const editorSpec = {
    load: function () {
        if (ui.isClassicMode()) return ui.delegateClassic('editor').load();
        return Promise.all([
            uci.load('nikkic'),
            nikkic.overview(''),
            nikkic.listProfiles(),
            nikkic.listRuleProviders(),
            nikkic.listProxyProviders()
        ]);
    },

    render: function (data) {
        if (ui.isClassicMode()) return ui.delegateClassic('editor').render(data);

        const ov = data[1] || {};
        const initStatus = ov.status || {};
        const initWarnings = ov.warnings || {};
        const profiles = (data[2] || []).filter(function (f) { return f && f.name; });
        const ruleProviders = (data[3] || []).filter(function (f) { return f && f.name; });
        const proxyProviders = (data[4] || []).filter(function (f) { return f && f.name; });
        const subscriptions = (uci.sections('nikkic', 'subscription') || []).filter(function (s) {
            return !(s['.name'] === 'subscription' && s.url === 'http://example.com/default.yaml');
        });

        // Build real file tabs: Mixin, actual local profiles, actual subscriptions, actual provider files, Startup config
        const files = [
            { key: 'mixin', label: _('File for Mixin'), path: nikkic.mixinFilePath }
        ];
        subscriptions.forEach(function (s) {
            files.push({
                key: 'sub:' + s['.name'],
                label: s.name || s['.name'],
                path: nikkic.subscriptionsDir + '/' + s['.name'] + '.yaml'
            });
        });
        profiles.forEach(function (p) {
            files.push({
                key: 'file:' + p.name,
                label: p.name,
                path: nikkic.profilesDir + '/' + p.name
            });
        });
        ruleProviders.forEach(function (rp) {
            files.push({
                key: 'rp:' + rp.name,
                label: rp.name,
                path: nikkic.ruleProvidersDir + '/' + rp.name
            });
        });
        proxyProviders.forEach(function (pp) {
            files.push({
                key: 'pp:' + pp.name,
                label: pp.name,
                path: nikkic.proxyProvidersDir + '/' + pp.name
            });
        });
        files.push({ key: 'run', label: _('Profile for Startup') + ' (' + _('Read only') + ')', path: nikkic.runProfilePath, readOnly: true });

        let activeFile = files[0];
        let originalContent = '';
        let loadVersion = 0;
        let pendingSave = null;
        let needsReload = false;

        const shell = ui.createShell({
            activeTab: 'editor',
            showSave: true,
            onReset: function () {
                if (textarea.disabled || activeFile.readOnly) return;
                textarea.value = originalContent;
                updateMeta();
                updateDirty();
            },
            onSave: function () {
                if (textarea.disabled || pendingSave) return;
                const version = loadVersion;
                const path = activeFile.path;
                const content = textarea.value;
                const changed = !activeFile.readOnly && content !== originalContent;
                if (!changed && !needsReload) return;
                const save = { path: path, write: null };
                pendingSave = save;
                return ui.saveWithSmartReload(shell, async function () {
                    if (!changed) return;
                    save.write = nikkic.writefile(path, content);
                    await save.write;
                    needsReload = true;
                    if (version === loadVersion) {
                        originalContent = content;
                    }
                }).then(function () {
                    needsReload = false;
                }).finally(function () {
                    pendingSave = null;
                    if (!textarea.disabled) updateDirty();
                });
            }
        });
        shell.applyStatus(initStatus);
        shell.applyWarnings(initWarnings);

        ui.attachStatusPoll(shell);

        const pathEl = E('span', { class: 'nk-mono nk-field-desc' }, activeFile.path);
        const metaEl = E('span', { class: 'nk-mono nk-field-desc' }, '0 B');
        const textarea = E('textarea', { class: 'nk-code-area', spellcheck: 'false' }, '');
        const tabsEl = E('div', { class: 'nk-subtabs' });

        function updateMeta() {
            const val = textarea.value;
            const lines = val ? val.split('\n').length : 0;
            const bytes = new Blob([val]).size;
            metaEl.textContent = lines + ' ' + _('lines') + ' · ' + (bytes >= 1024 ? (bytes / 1024).toFixed(1) + ' KB' : (bytes + ' B'));
        }

        function updateDirty() {
            shell.setDirtyCount(needsReload || (!activeFile.readOnly && textarea.value !== originalContent) ? 1 : 0);
        }

        async function loadFile(entry) {
            const version = ++loadVersion;
            activeFile = entry;
            tabsEl.querySelectorAll('.nk-subtab').forEach(function (b) {
                b.classList.toggle('is-active', b.dataset.key === entry.key);
            });
            pathEl.textContent = entry.path;
            textarea.disabled = true;
            textarea.value = _('Loading...');
            shell.setDirtyCount(0);
            if (pendingSave && pendingSave.path === entry.path && pendingSave.write) {
                await pendingSave.write.catch(function () {});
                if (version !== loadVersion) return;
            }
            let content;
            try {
                content = await fs.read_direct(entry.path);
            } catch {
                if (version !== loadVersion) return;
                textarea.value = _('Could not read the selected file. Reload the page to retry.');
                metaEl.textContent = '';
                return;
            }
            if (version !== loadVersion) return;
            originalContent = content;
            textarea.value = originalContent;
            textarea.disabled = false;
            textarea.readOnly = !!entry.readOnly;
            updateMeta();
            updateDirty();
        }

        files.forEach(function (entry) {
            const btn = E('button', {
                type: 'button',
                class: 'nk-subtab' + (entry.key === activeFile.key ? ' is-active' : ''),
                'data-key': entry.key,
                click: function () { loadFile(entry); }
            }, entry.label);
            tabsEl.appendChild(btn);
        });

        textarea.addEventListener('input', function () {
            updateMeta();
            updateDirty();
        });
        textarea.addEventListener('keydown', function (ev) {
            if (ev.key === 'Tab' && !textarea.readOnly) {
                ev.preventDefault();
                const s = textarea.selectionStart, end = textarea.selectionEnd;
                textarea.value = textarea.value.substring(0, s) + '  ' + textarea.value.substring(end);
                textarea.selectionStart = textarea.selectionEnd = s + 2;
                updateMeta();
                updateDirty();
            }
        });

        shell.content.appendChild(E('div', { class: 'nk-subtabs-row' }, [
            tabsEl,
            E('div', { style: 'display:flex;align-items:center;gap:10px;' }, [pathEl, metaEl])
        ]));
        shell.content.appendChild(E('div', { class: 'nk-card' }, [textarea]));

        loadFile(activeFile);
        return shell.root;
    }
};
if (ui.isClassicMode()) {
    editorSpec.handleSaveApply = function (ev, mode) {
        return this.handleSave(ev).then(function () {
            return mode === '0' ? nikkic.reload() : nikkic.restart();
        });
    };
    editorSpec.handleReset = null;
} else {
    editorSpec.handleSave = null;
    editorSpec.handleSaveApply = null;
    editorSpec.handleReset = null;
}
return view.extend(editorSpec);
