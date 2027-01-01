package com.jhotadhari.straymap;

import com.facebook.react.BaseReactPackage;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.module.model.ReactModuleInfo;
import com.facebook.react.module.model.ReactModuleInfoProvider;
import com.facebook.react.uimanager.ViewManager;

import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class ReactNativePackage extends BaseReactPackage {

    @Override
    public NativeModule getModule(String name, ReactApplicationContext reactContext) {
        if (name.equals(HelperModule.NAME)) {
            return new HelperModule(reactContext);
        } else if (name.equals(FsModule.NAME)) {
            return new FsModule(reactContext);
        } else if (name.equals(BackgroundTaskModule.NAME)) {
            return new BackgroundTaskModule(reactContext);
        } else if (name.equals(DownloadModule.NAME)) {
            return new DownloadModule(reactContext);
        } else if (name.equals(BackgroundMemoryModule.NAME)) {
            return new BackgroundMemoryModule(reactContext);
        } else {
            return null;
        }
    }

    @Override
    public List<ViewManager> createViewManagers(ReactApplicationContext reactContext) {
        return Arrays.asList(new BidirectionalScrollHostManager());
    }

    @Override
    public ReactModuleInfoProvider getReactModuleInfoProvider() {
        return () -> {
            Map<String, ReactModuleInfo> moduleInfos = new HashMap<>();
            moduleInfos.put(
                HelperModule.NAME,
                new ReactModuleInfo(
                    HelperModule.NAME,
                    HelperModule.NAME,
                    false, // canOverrideExistingModule
                    false, // needsEagerInit
                    false, // isCxxModule
                    true   // isTurboModule
                )
            );
            moduleInfos.put(
                FsModule.NAME,
                new ReactModuleInfo(
                    FsModule.NAME,
                    FsModule.NAME,
                    false, // canOverrideExistingModule
                    false, // needsEagerInit
                    false, // isCxxModule
                    true   // isTurboModule
                )
            );
            moduleInfos.put(
                BackgroundTaskModule.NAME,
                new ReactModuleInfo(
                    BackgroundTaskModule.NAME,
                    BackgroundTaskModule.NAME,
                    false, // canOverrideExistingModule
                    false, // needsEagerInit
                    false, // isCxxModule
                    true   // isTurboModule
                )
            );
            moduleInfos.put(
                DownloadModule.NAME,
                new ReactModuleInfo(
                    DownloadModule.NAME,
                    DownloadModule.NAME,
                    false, // canOverrideExistingModule
                    false, // needsEagerInit
                    false, // isCxxModule
                    true   // isTurboModule
                )
            );
            moduleInfos.put(
                BackgroundMemoryModule.NAME,
                new ReactModuleInfo(
                    BackgroundMemoryModule.NAME,
                    BackgroundMemoryModule.NAME,
                    false, // canOverrideExistingModule
                    false, // needsEagerInit
                    false, // isCxxModule
                    true   // isTurboModule
                )
            );
            return moduleInfos;
        };
    }

}
