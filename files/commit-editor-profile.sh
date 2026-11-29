#!/bin/sh
set -eu
run=/etc/nikkic/run
exec 9>"$run/.profile.lock"
flock -x 9
if [ "$2" != "$run/config.yaml" ]; then
    [ "$(readlink "$run/config.yaml")" = ".profile/config.yaml" ]
    target=$(readlink "$run/.profile")
    [ "$run/$target/config.yaml" = "$2" ] || exit 1
fi
[ ! -L "$2" ] && [ -f "$2" ] || exit 1
# rename() keeps a failed cross-filesystem move from falling back to a partial copy.
NIKKIC_EDIT_FROM="$1" NIKKIC_EDIT_TO="$2" ucode -e '
    import { rename } from "fs";
    exit(rename(getenv("NIKKIC_EDIT_FROM"), getenv("NIKKIC_EDIT_TO")) ? 0 : 1);
'
