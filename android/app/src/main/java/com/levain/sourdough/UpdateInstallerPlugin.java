package com.levain.sourdough;

import android.content.Intent;
import android.net.Uri;

import java.io.File;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Hands a downloaded APK to Android's package installer.
 *
 * A WebView cannot start that install itself, and the file lives in the app
 * cache, so the URI comes from the FileProvider already declared for sharing.
 * On Android 8+ the install also needs the user to allow installs from Ripe;
 * when that permission is missing this opens the system screen for it.
 */
@CapacitorPlugin(name = "UpdateInstaller")
public class UpdateInstallerPlugin extends Plugin {

    @PluginMethod
    public void install(PluginCall call) {
        String uriString = call.getString("uri");
        if (uriString == null || uriString.isEmpty()) {
            call.reject("No download to install.");
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && !getContext().getPackageManager().canRequestPackageInstalls()) {
            Intent settingsIntent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getContext().getPackageName()));
            settingsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try {
                getContext().startActivity(settingsIntent);
            } catch (Exception error) {
                call.reject("Could not open the install permission screen.");
                return;
            }
            JSObject result = new JSObject();
            result.put("needsPermission", true);
            call.resolve(result);
            return;
        }

        // Filesystem reports a file:// path; Android 7+ refuses to hand one of those
        // to another app, so the cache file goes out through the FileProvider.
        String path = uriString.startsWith("file://") ? uriString.substring("file://".length()) : uriString;
        File apk = new File(Uri.decode(path));
        if (!apk.exists()) {
            call.reject("The downloaded update is missing.");
            return;
        }

        Uri apkUri = FileProvider.getUriForFile(
                getContext(),
                getContext().getPackageName() + ".fileprovider",
                apk);

        Intent installIntent = new Intent(Intent.ACTION_VIEW);
        installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
        installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(installIntent);
        } catch (Exception error) {
            call.reject("Android would not open the installer: " + error.getMessage());
            return;
        }

        JSObject result = new JSObject();
        result.put("needsPermission", false);
        call.resolve(result);
    }
}
