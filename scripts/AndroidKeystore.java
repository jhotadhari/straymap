import java.io.File;
import java.io.IOException;
import java.security.KeyStore;
import java.security.UnrecoverableKeyException;
import java.util.Collections;

/**
 * Helper of android-signing.sh. Exit code 2: wrong password.
 *
 *   java AndroidKeystore.java <keystore> aliases        prints the aliases of all keys, STOREPASS is the password
 *   java AndroidKeystore.java <keystore> open <alias>   also opens this key with KEYPASS
 *
 * Not keytool: that ignores a separate key password in PKCS12 keystores, which Android Studio can create.
 */
class AndroidKeystore {
	public static void main(String[] args) throws Exception {
		try {
			KeyStore store = KeyStore.getInstance(new File(args[0]), System.getenv("STOREPASS").toCharArray());
			if (args[1].equals("aliases")) {
				for (String alias : Collections.list(store.aliases())) {
					if (store.isKeyEntry(alias)) System.out.println(alias);
				}
			} else if (store.getKey(args[2], System.getenv("KEYPASS").toCharArray()) == null) {
				throw new IllegalArgumentException("There is no key " + args[2] + " in " + args[0]);
			}
		} catch (UnrecoverableKeyException e) {
			System.exit(2);
		} catch (IOException e) {
			if (e.getCause() instanceof UnrecoverableKeyException) System.exit(2);
			throw e;
		}
	}
}
