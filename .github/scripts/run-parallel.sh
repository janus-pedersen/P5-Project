#!/usr/bin/env bash
# Runs each "name=command" argument at the same time, then prints every log in its own
# collapsible group with how long it took. Fails if any command failed.
# A command can start with `after "other name" && ...` to wait until that task has passed.
set -u
logs=$(mktemp -d)
export RUN_PARALLEL_LOGS=$logs

after() {
    until [ -e "$RUN_PARALLEL_LOGS/$1.status" ]; do sleep 0.1; done
    if [ "$(cat "$RUN_PARALLEL_LOGS/$1.status")" != 0 ]; then
        echo "Not run, because \"$1\" failed."
        return 1
    fi
}
export -f after

names=()
pids=()
for task in "$@"; do
    name=${task%%=*}
    command=${task#*=}
    names+=("$name")
    (
        start=$SECONDS
        bash -eo pipefail -c "$command" >"$logs/$name.log" 2>&1
        status=$?
        echo "$((SECONDS - start))" >"$logs/$name.seconds"
        echo "$status" >"$logs/$name.status"
        exit $status
    ) &
    pids+=($!)
done

failed=()
for i in "${!pids[@]}"; do
    name=${names[$i]}
    if wait "${pids[$i]}"; then result=passed; else result=FAILED; failed+=("$name"); fi
    echo "::group::$name ($result in $(cat "$logs/$name.seconds")s)"
    cat "$logs/$name.log"
    echo "::endgroup::"
done

for name in ${failed[@]+"${failed[@]}"}; do
    echo "::error title=$name failed::Open the \"$name\" group above for the output."
done
[ ${#failed[@]} -eq 0 ]
