#!/usr/bin/env bash
# The release key on this machine: the keystore at ~/.config/straymap/straymap.jks (a file or a symlink), its alias
# and passwords in the system keychain (libsecret). Gradle asks this script (android/app/signing.gradle), so a signed
# build needs no preparation. The APP_KEYSTORE_* variables win when they are set, as in CI.
#
# Usage: scripts/android-signing.sh store [keystore]   ask for the password and keep it in the keychain;
#                                                      [keystore]: also link the default place to this file
#        scripts/android-signing.sh check              say what is there and whether it fits; shows no secret
#        scripts/android-signing.sh get                for Gradle: prints path, alias, keystore password and
#                                                      key password, one per line. Exit code 3: no keystore
set -uo pipefail

app="straymap"
service="$app-android-signing"
keystore="$HOME/.config/$app/$app.jks"

die() {
	echo "$1" >&2
	exit "${2:-1}"
}

need_keychain() {
	command -v secret-tool >/dev/null ||
		die "secret-tool is missing: install it (Debian/Ubuntu: apt install libsecret-tools), or set the APP_KEYSTORE_* variables."
}

# A locked keychain asks the user to unlock it. Don't wait forever when nobody is there.
lookup() { timeout 60 secret-tool lookup service "$service" entry "$1" 2>/dev/null; }

# From stdin, so that no secret is an argument that other processes could see.
save() { printf '%s' "$2" | secret-tool store --label="$app Android signing: $1" service "$service" entry "$1"; }

# keystore_tool aliases | open <alias>: see AndroidKeystore.java. Prints nothing about a wrong password (exit code 2),
# stops on any other error.
keystore_tool() {
	"${JAVA_HOME:+$JAVA_HOME/bin/}java" "$(dirname "${BASH_SOURCE[0]}")/AndroidKeystore.java" "$keystore" "$@"
	local status=$?
	((status == 0 || status == 2)) || die "Could not read $keystore"
	return $status
}

need_java() {
	"${JAVA_HOME:+$JAVA_HOME/bin/}java" --source 17 --version >/dev/null 2>&1 ||
		die "Java 17 or newer is missing: install it, or set JAVA_HOME."
}

link() {
	local source
	[[ -f "$1" ]] || die "No such file: $1"
	source="$(realpath -s "$1")"
	[[ "$source" != "$keystore" ]] || return 0
	[[ ! -e "$keystore" || -L "$keystore" ]] ||
		die "$keystore is a file already. Move it away first if you want a link there."
	mkdir -p "$(dirname "$keystore")" && ln -sfn "$source" "$keystore" || die "Could not link $keystore"
	echo "Linked $keystore -> $source"
}

store() {
	local store_password key_password aliases alias_name
	need_keychain
	need_java
	[[ -z "${1:-}" ]] || link "$1"
	[[ -f "$keystore" ]] || die "No keystore at $keystore. Name it: scripts/android-signing.sh store <keystore>"

	IFS= read -rsp "Password of the keystore (nothing shows while you type): " store_password
	echo
	aliases="$(STOREPASS="$store_password" keystore_tool aliases)"
	case $? in
		0) ;;
		2) die "This password does not open $keystore. Nothing was stored." ;;
		*) exit 1 ;;
	esac
	[[ -n "$aliases" ]] || die "$keystore contains no key. Nothing was stored."

	alias_name="$aliases"
	if [[ "$aliases" == *$'\n'* ]]; then
		printf 'The keystore contains several keys:\n%s\n' "$aliases"
		IFS= read -rp "Alias of the key to sign with: " alias_name
		grep -qxF -- "$alias_name" <<<"$aliases" || die "There is no key $alias_name. Nothing was stored."
	fi

	key_password="$store_password"
	if ! STOREPASS="$store_password" KEYPASS="$key_password" keystore_tool open "$alias_name"; then
		IFS= read -rsp "The key $alias_name has its own password: " key_password
		echo
		STOREPASS="$store_password" KEYPASS="$key_password" keystore_tool open "$alias_name" ||
			die "This password does not open the key $alias_name. Nothing was stored."
	fi

	save alias "$alias_name" && save keystore-password "$store_password" && save key-password "$key_password" ||
		die "Could not write to the system keychain. Run this again."
	echo "Stored in the system keychain. Android builds are now signed with the key $alias_name."
}

# Sets alias_name, store_password and key_password.
load() {
	[[ -f "$keystore" ]] || die "No keystore at $keystore. To use one: scripts/android-signing.sh store <keystore>" 3
	need_keychain
	alias_name="$(lookup alias)" && store_password="$(lookup keystore-password)" &&
		key_password="$(lookup key-password)" ||
		die "There is a keystore at $keystore, but no readable password in the system keychain. Unlock the keychain, or run scripts/android-signing.sh store"
}

get() {
	load
	printf '%s\n' "$keystore" "$alias_name" "$store_password" "$key_password"
}

check() {
	load
	need_java
	echo "Keystore: $keystore"
	STOREPASS="$store_password" KEYPASS="$key_password" keystore_tool open "$alias_name" ||
		die "The passwords in the system keychain do not open the key $alias_name: run scripts/android-signing.sh store"
	echo "Passwords: in the system keychain, they open the key $alias_name"
}

case "${1:-}" in
	store) store "${2:-}" ;;
	check) check ;;
	get) get ;;
	*)
		sed -n '2,/^set /{/^#/s/^# \{0,1\}//p}' "${BASH_SOURCE[0]}"
		exit 1
		;;
esac
