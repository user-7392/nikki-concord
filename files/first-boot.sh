#!/bin/sh
set -eu
umask 077
config_dir=${UCI_CONFIG_DIR:-/etc/config}
[ -f "$config_dir/nikkic" ] || exit 0
cd "$config_dir"
exec 9<.
flock -x 9

NIKKIC_UCI_DIR=$(pwd -P) ucode - <<'UCODE'
import { open } from 'fs';
import { cursor, error } from 'uci';

const dir = getenv('NIKKIC_UCI_DIR');
const config = cursor(dir, null, '');
// An absolute filename keeps this commit out of the shared UCI delta files.
if (!config.load(dir + '/nikkic'))
    die('Nikki Concord: could not read the saved configuration: ' + error() + '\n');
if (config.get('nikkic', 'config', 'init') != '1')
    exit(0);

const random = open('/dev/urandom', 'r');
const bytes = random?.read(56);
if (length(bytes) != 56)
    die('Nikki Concord: could not generate initialization credentials.\n');
random.close();

if (!config.set('nikkic', 'mixin', 'api_secret', hexenc(substr(bytes, 0, 32))) ||
    !config.set('nikkic', '@authentication[0]', 'password', hexenc(substr(bytes, 32, 24))) ||
    !config.delete('nikkic', 'config', 'init') ||
    !config.commit('nikkic'))
    die('Nikki Concord: could not commit initialization: ' + error() + '\n');
UCODE
