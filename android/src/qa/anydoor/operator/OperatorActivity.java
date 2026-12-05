package qa.anydoor.operator;

import android.app.Activity;
import android.content.pm.ApplicationInfo;
import android.net.Uri;
import android.os.Bundle;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;

public final class OperatorActivity extends Activity {
    private WebView portal;
    private Uri home;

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
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptThirdPartyCookies(portal, false);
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
