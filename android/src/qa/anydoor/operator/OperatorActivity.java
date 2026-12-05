package qa.anydoor.operator;

import android.app.Activity;
import android.Manifest;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;

public final class OperatorActivity extends Activity {
    private static final int LOCATION_REQUEST = 100;
    private WebView portal;
    private Uri home;
    private GeolocationPermissions.Callback locationCallback;
    private String locationOrigin;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        home = Uri.parse(getString(R.string.portal_url));
        portal = new WebView(this);
        WebView.setWebContentsDebuggingEnabled(
            (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        WebSettings settings = portal.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setUserAgentString(settings.getUserAgentString() + " AnyDoorOperator/1.0");
        settings.setDomStorageEnabled(true);
        settings.setGeolocationEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptThirdPartyCookies(portal, false);
        portal.setWebChromeClient(new WebChromeClient() {
            @Override public void onGeolocationPermissionsShowPrompt(
                    String origin, GeolocationPermissions.Callback callback) {
                Uri source = Uri.parse(origin);
                if (!home.getScheme().equals(source.getScheme())
                        || !home.getEncodedAuthority().equals(source.getEncodedAuthority())
                        || locationCallback != null) {
                    callback.invoke(origin, false, false);
                    return;
                }
                if (hasLocationPermission()) {
                    callback.invoke(origin, true, false);
                    return;
                }
                locationCallback = callback;
                locationOrigin = origin;
                requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION,
                        Manifest.permission.ACCESS_FINE_LOCATION}, LOCATION_REQUEST);
            }
        });
        portal.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri target = request.getUrl();
                return !home.getScheme().equals(target.getScheme())
                    || !home.getEncodedAuthority().equals(target.getEncodedAuthority());
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) {
                    Button retry = new Button(OperatorActivity.this);
                    retry.setText("Portal unavailable · retry connection");
                    retry.setOnClickListener(v -> openPortal());
                    setContentView(retry);
                }
            }
        });
        openPortal();
    }
    private boolean hasLocationPermission() {
        return checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
                == PackageManager.PERMISSION_GRANTED
            || checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
    }
    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions,
                                                     int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode == LOCATION_REQUEST && locationCallback != null) {
            locationCallback.invoke(locationOrigin, hasLocationPermission(), false);
            locationCallback = null;
            locationOrigin = null;
        }
    }
    private void openPortal() {
        if (portal.getParent() == null) setContentView(portal);
        portal.loadUrl(home.toString());
    }
    @Override protected void onPause() {
        portal.onPause();
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        portal.onResume();
    }
    @Override protected void onDestroy() {
        if (portal.getParent() != null) ((ViewGroup)portal.getParent()).removeView(portal);
        portal.destroy();
        super.onDestroy();
    }
}
