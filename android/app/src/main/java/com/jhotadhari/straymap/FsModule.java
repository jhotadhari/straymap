package com.jhotadhari.straymap;

import android.os.Build;
import android.util.Log;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.bridge.WritableNativeArray;
import com.facebook.react.bridge.WritableNativeMap;
import com.facebook.react.module.annotations.ReactModule;

import org.apache.commons.io.FileUtils;

import java.io.File;
import java.io.IOException;
import java.nio.file.FileVisitOption;
import java.nio.file.FileVisitResult;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.SimpleFileVisitor;
import java.nio.file.attribute.BasicFileAttributes;
import java.text.DecimalFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.EnumSet;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.logging.FileHandler;


@ReactModule(name = FsModule.NAME)
public class FsModule extends NativeFsModuleSpec {

	public static final String NAME = "FsModule";

	ReactContext reactContext;
	private final ExecutorService executor = Executors.newSingleThreadExecutor();
	private volatile boolean mShuttingDown = false;

	public FsModule(@Nullable ReactApplicationContext reactContext_) {
		super(reactContext_);
		reactContext = reactContext_;
	}

	@NonNull
	@Override
    public String getName() {
        return NAME;
    }

	@Override
	public void invalidate() {
		mShuttingDown = true;
		executor.shutdown();
		super.invalidate();
	}

	protected boolean isAtLeastO() {
		return Build.VERSION.SDK_INT >= Build.VERSION_CODES.O;
	}

	protected WritableMap createMap() {
		return new WritableNativeMap();
	}

	protected WritableArray createArray() {
		return new WritableNativeArray();
	}

	protected MatchExtensionsPredicate createPredicate(String[] extensions) {
		return new MatchExtensionsPredicate(extensions);
	}

    @ReactMethod
    public void getInfo( String navDir, @Nullable ReadableArray extensions, boolean recursive, @Nullable Boolean stopOnFirstMatch, @Nullable Double maxDepth, Promise promise ) {
		executor.execute(() -> {
			try {
				WritableMap response = createMap();
				File path = new File( navDir );

				// navParent
				response.putString( "navParent", String.valueOf( path.getParent() ) );

				String[] extensionsStrings = extensions != null
					? extensions.toArrayList().toArray( new String[ 0 ] )
					: new String[ 0 ];

				// navChildren
				WritableArray navChildrenArray = createArray();
				final boolean stopOnMatch = stopOnFirstMatch != null ? stopOnFirstMatch : false;
				final int depthLimit = maxDepth != null ? maxDepth.intValue() : Integer.MAX_VALUE;
				this.walk(
					path,
					createPredicate( extensionsStrings ),
					recursive,
					stopOnMatch,
					depthLimit,
					0,
					new FileHandler() {
						@Override
						void handle( File file ) {
							int depth = file.toString().replace(
								path.toString() + '/',
								""
							).split( "/" ).length - 1;
							WritableMap fileInfoMap = createMap();
							fileInfoMap.putString( "name", file.toString() );
							fileInfoMap.putInt( "depth", depth );
							fileInfoMap.putBoolean( "isDir", file.isDirectory() );
							fileInfoMap.putBoolean( "isFile", file.isFile() );
							fileInfoMap.putBoolean( "canRead", file.canRead() );
							fileInfoMap.putBoolean( "canExecute", file.canExecute() );
							fileInfoMap.putDouble( "size", (double) file.length() );
							navChildrenArray.pushMap( fileInfoMap );
						}
					}
				);
				response.putArray( "navChildren", navChildrenArray );

				// Return response
				if ( !mShuttingDown ) {
					promise.resolve( response );
				}
			} catch(Exception e) {
				if ( !mShuttingDown ) {
					promise.reject("Error", e);
				}
			}
		});
	}

	protected boolean walk( File startPath, MatchExtensionsPredicate filter, Boolean recursive, boolean stopOnFirstMatch, int maxDepth, int currentDepth, FileHandler handler ) {
		if ( !startPath.isDirectory() || currentDepth > maxDepth ) return false;
		boolean shouldWalk = recursive && ! stopOnFirstMatch;
		if ( isAtLeastO() ) {
			File[] files = startPath.listFiles();
			if ( files == null ) return false;
			boolean foundMatch = false;
			for (File file : files) {
				if (! file.isDirectory() && ! file.getName().startsWith( "." ) && filter.test(file.toPath())) {
					foundMatch = true;
					handler.handle( file );
				}
			}
			if ( foundMatch && stopOnFirstMatch ) {
				return true;
			}
			if ( shouldWalk || ( recursive && ! foundMatch ) ) {
				for (File file : files ) {
					if ( file.isDirectory() && ! file.getName().startsWith( "." ) ) {
						if ( this.walk( file, filter, recursive, stopOnFirstMatch, maxDepth, currentDepth + 1, handler ) ) {
							return true;
						}
					}
				}
			}
		}
		return false;
	}

    @ReactMethod
    public void deleteDir( String path, Promise promise ) {
		try {
			File file = new File( path );
			FileUtils.deleteDirectory(file);
			promise.resolve( true );
		} catch(Exception e) {
			promise.reject("Error", e);
		}
	}

	/**
	 * Lightweight recursive listing for the import feature: returns a
	 * plain String[] of matching file paths instead of the full per-file
	 * info maps that getInfo ships over the bridge (a huge payload for
	 * directories with thousands of files).
	 */
	@ReactMethod
	public void listFilePaths( String dir, @Nullable ReadableArray extensions, boolean recursive, Promise promise ) {
		executor.execute(() -> {
			try {
				String[] extensionsStrings = extensions != null
					? extensions.toArrayList().toArray( new String[ 0 ] )
					: new String[ 0 ];
				List<String> paths = new ArrayList<>();
				this.walkPaths( new File( dir ), createPredicate( extensionsStrings ), recursive, paths );
				WritableArray result = createArray();
				for ( String path : paths ) {
					result.pushString( path );
				}
				if ( !mShuttingDown ) {
					promise.resolve( result );
				}
			} catch(Exception e) {
				if ( !mShuttingDown ) {
					promise.reject("Error", e);
				}
			}
		});
	}

	private volatile int listedCount = 0;

	/**
	 * Path and size of the matching files, also in subfolders. One file system
	 * call per file and no map per file, for folders with thousands of files.
	 * Hidden files and folders are left out.
	 */
	@ReactMethod
	public void listFileSizes( String dir, @Nullable ReadableArray extensions, Promise promise ) {
		executor.execute(() -> {
			try {
				String[] extensionsStrings = extensions != null
					? extensions.toArrayList().toArray( new String[ 0 ] )
					: new String[ 0 ];
				WritableArray paths = createArray();
				WritableArray sizes = createArray();
				listedCount = 0;
				this.walkSizes( new File( dir ), createPredicate( extensionsStrings ), paths, sizes );
				WritableMap result = createMap();
				result.putArray( "paths", paths );
				result.putArray( "sizes", sizes );
				if ( !mShuttingDown ) {
					promise.resolve( result );
				}
			} catch(Exception e) {
				if ( !mShuttingDown ) {
					promise.reject("Error", e);
				}
			}
		});
	}

	@ReactMethod
	public void getListedCount( Promise promise ) {
		promise.resolve( listedCount );
	}

	protected void walkSizes( File start, MatchExtensionsPredicate filter, WritableArray paths, WritableArray sizes ) throws IOException {
		if ( !isAtLeastO() || !start.isDirectory() ) return;
		Path root = start.toPath();
		// Linked folders are read, too, as getInfo does; a loop ends in visitFileFailed.
		Files.walkFileTree( root, EnumSet.of( FileVisitOption.FOLLOW_LINKS ), Integer.MAX_VALUE, new SimpleFileVisitor<Path>() {
			private boolean isHidden( Path path ) {
				return !path.equals( root ) && path.getFileName().toString().startsWith( "." );
			}

			@Override
			public FileVisitResult preVisitDirectory( Path path, BasicFileAttributes attributes ) {
				return isHidden( path ) ? FileVisitResult.SKIP_SUBTREE : FileVisitResult.CONTINUE;
			}

			@Override
			public FileVisitResult visitFile( Path path, BasicFileAttributes attributes ) {
				if ( attributes.isRegularFile() && !isHidden( path ) && filter.test( path ) ) {
					paths.pushString( path.toString() );
					sizes.pushDouble( (double) attributes.size() );
					listedCount++;
				}
				return FileVisitResult.CONTINUE;
			}

			@Override
			public FileVisitResult visitFileFailed( Path path, IOException e ) {
				return FileVisitResult.CONTINUE;
			}
		} );
	}

	protected void walkPaths( File startPath, MatchExtensionsPredicate filter, boolean recursive, List<String> out ) {
		if ( !startPath.isDirectory() || !isAtLeastO() ) return;
		File[] files = startPath.listFiles();
		if ( files == null ) return;
		for ( File file : files ) {
			if ( file.isDirectory() ) {
				if ( recursive && ! file.getName().startsWith( "." ) ) {
					walkPaths( file, filter, recursive, out );
				}
			} else if ( ! file.getName().startsWith( "." ) && filter.test( file.toPath() ) ) {
				out.add( file.toString() );
			}
		}
	}

	    @ReactMethod
	    public void deleteFile( String path, Promise promise ) {
			try {
				File file = new File( path );
				if ( ! file.exists() ) {
					promise.reject( "Error", "File does not exist: " + path );
					return;
				}
				if ( file.isDirectory() ) {
					promise.reject( "Error", "Path is a directory, use deleteDir instead: " + path );
					return;
				}
				boolean result = file.delete();
				promise.resolve( result );
			} catch( Exception e ) {
				promise.reject( "Error", e );
			}
		}

	    @ReactMethod
	    public void renameFile( String oldPath, String newPath, Promise promise ) {
			try {
				File oldFile = new File( oldPath );
				if ( ! oldFile.exists() ) {
					promise.reject( "Error", "File does not exist: " + oldPath );
					return;
				}
				File newFile = new File( newPath );
				if ( newFile.exists() ) {
					promise.reject( "Error", "Target already exists: " + newPath );
					return;
				}
				File parentDir = newFile.getParentFile();
				if ( parentDir != null && ! parentDir.exists() ) {
					parentDir.mkdirs();
				}
				boolean result = oldFile.renameTo( newFile );
				if ( ! result ) {
					FileUtils.copyFile( oldFile, newFile );
					oldFile.delete();
				}
				promise.resolve( true );
			} catch( Exception e ) {
				promise.reject( "Error", e );
			}
		}

	    @ReactMethod
	    public void copyFile( String sourcePath, String destPath, Promise promise ) {
			try {
				File sourceFile = new File( sourcePath );
				if ( ! sourceFile.exists() ) {
					promise.reject( "Error", "Source file does not exist: " + sourcePath );
					return;
				}
				if ( sourceFile.isDirectory() ) {
					promise.reject( "Error", "Source is a directory: " + sourcePath );
					return;
				}
				File destFile = new File( destPath );
				if ( destFile.exists() ) {
					promise.reject( "Error", "Target already exists: " + destPath );
					return;
				}
				File parentDir = destFile.getParentFile();
				if ( parentDir != null && ! parentDir.exists() ) {
					parentDir.mkdirs();
				}
				FileUtils.copyFile( sourceFile, destFile );
				promise.resolve( true );
			} catch( Exception e ) {
				promise.reject( "Error", e );
			}
		}
    @ReactMethod
    public void getCacheInfo( Promise promise ) {
        try {
			WritableArray responseCacheDirs = createArray();
			List<File> cacheDirs = new ArrayList<>();
			cacheDirs.add( getReactApplicationContext().getCacheDir() );
			Collections.addAll( cacheDirs, getReactApplicationContext().getExternalCacheDirs() );
			// Loop cache dirs.
			for ( int i = 0; i < cacheDirs.size(); i++ ) {
				File cacheDir = cacheDirs.get( i );
				WritableMap fileMap = createMap();
				fileMap.putString( "path", cacheDir.toString() );
				// Loop cacheSubDirs.
				WritableArray caches = createArray();
				File[] cacheSubDirs = cacheDir.listFiles();
				if ( null != cacheSubDirs ) {
					for ( File cacheSubDir : cacheSubDirs ) {
						if ( ! cacheSubDir.isDirectory() ) {
							continue;
						}
						WritableMap fileInfoMap = createMap();
						String readableSize = getReadableSize( FileUtils.sizeOfDirectory( cacheSubDir ) );
						fileInfoMap.putString( "basename", cacheSubDir.toString().replace( cacheDir.toString() + "/", "" ) );
						fileInfoMap.putString( "readableSize", readableSize );
						caches.pushMap( fileInfoMap );
					}
					fileMap.putArray( "caches", caches );
					responseCacheDirs.pushMap( fileMap );
				}
			}
            promise.resolve( responseCacheDirs );
        } catch(Exception e) {
            promise.reject("Error", e);
        }
    }

	// https://www.baeldung.com/java-folder-size#human-readable-size
	public static String getReadableSize( long size ) {
		if ( size == 0 ) {
			return "0 B";
		}
		String[] units = new String[] { "B", "KB", "MB", "GB", "TB" };
		int unitIndex = (int) (Math.log10(size) / 3);
		double unitValue = 1L << (unitIndex * 10);
		return new DecimalFormat("#,##0.#")
				.format(size / unitValue) + " "
				+ units[unitIndex];
	}

	abstract static protected class FileHandler {
		abstract void handle( File file );
	}

}
