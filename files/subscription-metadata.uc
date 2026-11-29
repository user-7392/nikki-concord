'use strict';

import { cursor } from 'uci';

const section = ARGV[0], success = ARGV[1], updated = ARGV[2];
const config = cursor('/etc/config', null, '');
// The journal token is authoritative only after it reaches the committed file.
if (!config?.load('/etc/config/nikkic'))
    exit(1);
if (success == 'token') {
    print(config.get('nikkic', section, 'update_transaction') ?? '', '\n');
    exit(0);
}
if (config.get('nikkic', section) != 'subscription')
    exit(1);

if (success == '1') {
    const fields = [ 'expire', 'upload', 'download', 'total', 'used', 'avaliable' ];
    const old = config.get_all('nikkic', section);
    for (let field in fields) {
        if (old[field] != null && !config.delete('nikkic', section, field))
            exit(1);
    }
    for (let i = 4; i < length(ARGV); i += 2) {
        if (!config.set('nikkic', section, ARGV[i], ARGV[i + 1]))
            exit(1);
    }
    if (!config.set('nikkic', section, 'update', updated) ||
        !config.set('nikkic', section, 'update_transaction', ARGV[3]))
        exit(1);
}

exit(config.set('nikkic', section, 'success', success) && config.commit('nikkic') ? 0 : 1);
