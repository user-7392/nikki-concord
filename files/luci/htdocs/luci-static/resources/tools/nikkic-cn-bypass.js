'use strict';
'require baseclass';
'require tools.nikkic as nikkic';

return baseclass.extend({
    render: function() {
        const ipv4 = E('a', { target: '_blank', rel: 'noopener noreferrer' });
        const ipv6 = E('a', { target: '_blank', rel: 'noopener noreferrer' });
        const toggle = E('input', { type: 'checkbox', disabled: '', change: updateControls });
        const time = E('input', {
            type: 'time', value: '05:23', disabled: '', 'aria-label': _('Daily update time')
        });
        const save = E('button', {
            type: 'button', class: 'btn cbi-button cbi-button-action', disabled: '', click: apply
        }, _('Save update schedule'));
        const status = E('div', { role: 'status', 'aria-live': 'polite' });
        let loaded = false;
        let busy = false;

        function updateControls() {
            toggle.disabled = save.disabled = !loaded || busy;
            time.disabled = toggle.disabled || !toggle.checked;
        }

        function show(result) {
            if (!result.ok) throw new Error();
            // The backend supplies a fixed HTTPS address from the updater.
            for (const link of [ipv4, ipv6]) {
                link.href = result.source;
                link.textContent = result.source;
            }
            toggle.checked = !!result.time;
            if (result.time) time.value = result.time;
            loaded = true;
            updateControls();
        }

        async function apply() {
            if (toggle.checked && !/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(time.value)) {
                status.textContent = _('Select a daily update time.');
                return;
            }
            busy = true;
            updateControls();
            try {
                show(await nikkic.cnBypassSchedule(toggle.checked ? time.value : 'off'));
                status.textContent = _('Update schedule saved.');
            } catch (_) {
                status.textContent = _('Could not save the update schedule.');
            } finally {
                busy = false;
                updateControls();
            }
        }

        nikkic.cnBypassStatus().then(show).catch(function() {
            status.textContent = _('Could not read the mainland IP update settings.');
        });
        return E('div', { style: 'margin:12px 0;overflow-wrap:anywhere' }, [
            E('div', {}, [E('strong', {}, _('CNIP (IPv4) source')), ' ', ipv4]),
            E('div', {}, [E('strong', {}, _('CNIPv6 (IPv6) source')), ' ', ipv6]),
            E('div', { style: 'display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:8px' }, [
                E('label', {}, [toggle, ' ', _('Update mainland IP lists daily')]),
                E('label', {}, [time, ' ', _('Router local time')]),
                save
            ]),
            status
        ]);
    }
});
