'use strict';
'require baseclass';
'require tools.nikkic as nikkic';

return baseclass.extend({
    render: function (classic) {
        const download = E('button', {
            type: 'button',
            class: classic ? 'btn cbi-button cbi-button-action' : 'nk-btn nk-btn-accent',
            disabled: '',
            click: function () { return run('download'); }
        }, _('Download Tailscale'));
        const toggle = E('input', { type: 'checkbox', disabled: '', change: function () {
            return run(toggle.checked ? 'enable' : 'disable');
        } });
        const message = E('div', { role: 'status', 'aria-live': 'polite' });
        const title = E('h3', { class: classic ? '' : 'nk-deck-title' }, _('Tailscale'));
        const controls = [
            message,
            E('p', {}, _('Changing this setting restarts the service if it is running.')),
            E('div', { style: 'display:flex;align-items:center;gap:12px;flex-wrap:wrap' }, [
                download,
                E('label', {}, [toggle, ' ', _('Enable Tailscale')])
            ])
        ];
        const root = E('section', { class: classic ? 'cbi-section' : 'nk-deck-card is-open' }, classic
            ? [title, E('div', { class: 'cbi-section-node' }, controls)]
            : [E('div', { class: 'nk-deck-head' }, [title]), E('div', { class: 'nk-deck-body' }, controls)]);
        let last = {};
        let timer;
        const messages = {
            downloading: _('Downloading Tailscale…'),
            applying: _('Applying Tailscale setting…'),
            insufficient_space: _('Not enough storage to download Tailscale.'),
            interrupted: _('Tailscale operation was interrupted. Try again.'),
            download_failed: _('Tailscale download failed. Try again.'),
            verification_failed: _('Tailscale download failed verification.'),
            restart_failed: _('Service restart failed. Check the service status and try again.'),
            storage_failed: _('Could not save the Tailscale component or setting.'),
            upgrade_busy: _('Wait for the package upgrade to finish before changing Tailscale.'),
            not_installed: _('Download the Tailscale component for this version first.')
        };

        function show(info) {
            last = info;
            const busy = info.state === 'downloading' || info.state === 'applying';
            download.disabled = busy || info.supported !== true;
            toggle.disabled = busy || info.supported !== true || (!info.installed && !info.enabled);
            toggle.checked = info.enabled === true;
            message.textContent = messages[info.state] || (info.supported !== true
                ? _('This installation does not support the Tailscale download.')
                : !info.installed ? _('Download the Tailscale component for this version first.')
                : info.enabled ? _('Tailscale downloaded and enabled.') : _('Tailscale downloaded.'));
            clearTimeout(timer);
            if (busy) timer = setTimeout(function () {
                if (root.isConnected) refresh();
            }, 1000);
        }

        async function refresh() {
            try {
                show(await nikkic.tailscaleStatus());
            } catch (_) {
                show(last);
                message.textContent = _('Could not read Tailscale status.');
            }
        }

        async function run(action) {
            clearTimeout(timer);
            download.disabled = toggle.disabled = true;
            try {
                show(await nikkic.tailscaleAction(action));
            } catch (_) {
                await refresh();
                message.textContent = _('Tailscale operation failed. Try again.');
            }
        }

        refresh();
        return root;
    }
});
