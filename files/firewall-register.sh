#!/bin/sh
set -eu

[ -z "${IPKG_INSTROOT:-}" ] || exit 0
[ "${IPKG_NO_SCRIPT:-0}" != 1 ] || exit 0
config_dir=${UCI_CONFIG_DIR:-/etc/config}
[ -f "$config_dir/firewall" ] || exit 0
cd "$config_dir"
exec 9<.
flock -x 9

NIKKIC_UCI_DIR=$(pwd -P) NIKKIC_REMOVE_FIREWALL=${NIKKIC_REMOVE_FIREWALL:-0} ucode - <<'UCODE'
import { cursor, error } from 'uci';

const dir = getenv('NIKKIC_UCI_DIR');
const config = cursor(dir, null, '');
const staged = cursor(dir, null, '');
// Check pending ownership too, but commit only changes made to the file on disk.
if (!config.load(dir + '/firewall') || !staged.load('firewall'))
    die('Nikki Concord: could not load the firewall configuration: ' + error() + '\n');

const saved = config.get_all('firewall', 'nikkic');
const pending = staged.get_all('firewall', 'nikkic');
const path = '/etc/nikkic/scripts/firewall_include.sh';
const remove = getenv('NIKKIC_REMOVE_FIREWALL') == '1';
function owned(section) {
    return section?.['.type'] == 'include' && section.path == path;
}
function complete(section) {
    return owned(section) && section.type == 'script' && section.fw4_compatible == '1';
}

if ((saved && !owned(saved)) || (pending && !owned(pending))) {
    if (remove)
        exit(0);
    die('Nikki Concord: firewall.nikkic is already used by another configuration.\n');
}

if (remove) {
    if (!saved)
        exit(0);
    if (!config.delete('firewall', 'nikkic'))
        die('Nikki Concord: could not remove the firewall include: ' + error() + '\n');
} else {
    if (complete(saved))
        exit(0);
    if ((!saved && !config.set('firewall', 'nikkic', 'include')) ||
        !config.set('firewall', 'nikkic', 'type', 'script') ||
        !config.set('firewall', 'nikkic', 'path', path) ||
        !config.set('firewall', 'nikkic', 'fw4_compatible', '1'))
        die('Nikki Concord: could not prepare the firewall include: ' + error() + '\n');
}

if (!config.commit('firewall'))
    die('Nikki Concord: could not commit the firewall configuration: ' + error() + '\n');
UCODE
