package pg.awari.voters.pilot;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.view.*;
import android.webkit.*;
import java.io.*;
import java.util.*;

public final class MainActivity extends Activity {
  static final String HOST="appassets.androidplatform.net";
  static final String CAMERA="android.permission.CAMERA";
  WebView web;
  String gpsOrigin;
  GeolocationPermissions.Callback gpsCallback;
  static final String COARSE="android.permission.ACCESS_COARSE_LOCATION", FINE="android.permission.ACCESS_FINE_LOCATION";
  boolean gpsGranted(){
    return checkSelfPermission(COARSE)==PackageManager.PERMISSION_GRANTED || checkSelfPermission(FINE)==PackageManager.PERMISSION_GRANTED;
  }
  final Runnable batteryReport=new Runnable(){
    public void run(){
      if(web==null || isFinishing())return;
      int level=getSystemService(android.os.BatteryManager.class).getIntProperty(android.os.BatteryManager.BATTERY_PROPERTY_CAPACITY);
      if(level>=0 && level<=100)web.evaluateJavascript("window.awariBattery="+level,null);
      web.postDelayed(this,60000);
    }
  };
  PermissionRequest pending;
  ValueCallback<Uri[]> file;
  static boolean local(Uri u){
    return "https".equals(u.getScheme()) && HOST.equals(u.getHost()) && u.getPort()==-1;
  }
  @Override public void onCreate(Bundle b){
    super.onCreate(b);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
    web=new WebView(this);
    web.setOnApplyWindowInsetsListener((v,i)->{
      if(android.os.Build.VERSION.SDK_INT>=30){
        android.graphics.Insets p=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
        v.setPadding(p.left,p.top,p.right,p.bottom);
      }
      return i;
    });
    setContentView(web);
    WebSettings s=web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);s.setGeolocationEnabled(true);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    web.setWebViewClient(new WebViewClient(){
      public void onPageFinished(WebView w,String url){
        w.removeCallbacks(batteryReport);
        if(local(Uri.parse(url)))w.post(batteryReport);
      }
      public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest r){return true;}
      public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r){
        Uri u=r.getUrl();
        if(!r.isForMainFrame() && "https".equals(u.getScheme()) && "pvncjufvgdccyibqelrw.supabase.co".equals(u.getHost()))return null;
        String path=u.getPath();
        if(local(u) && path!=null && path.matches("/[a-zA-Z0-9_./-]+") && !path.contains("..") && !path.endsWith("service-worker.js")){
          try{
            String mime=path.endsWith(".js")?"application/javascript":path.endsWith(".css")?"text/css":path.endsWith(".png")?"image/png":path.endsWith(".html")?"text/html":"application/json";
            return new WebResourceResponse(mime,path.endsWith(".png")?null:"UTF-8",getAssets().open(path.substring(1)));
          }catch(IOException ignored){}
        }
        return new WebResourceResponse("text/plain","UTF-8",404,"Unavailable",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
      }
    });
    web.setWebChromeClient(new WebChromeClient(){
      public void onGeolocationPermissionsShowPrompt(String origin,GeolocationPermissions.Callback cb){
        if(!local(Uri.parse(origin)) || gpsCallback!=null){cb.invoke(origin,false,false);return;}
        if(gpsGranted()){cb.invoke(origin,true,false);return;}
        gpsOrigin=origin;gpsCallback=cb;requestPermissions(new String[]{FINE,COARSE},3);
      }
      public void onGeolocationPermissionsHidePrompt(){gpsCallback=null;}
      public void onPermissionRequest(PermissionRequest p){
        if(!local(p.getOrigin()) || pending!=null || !Arrays.asList(p.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)){p.deny();return;}
        if(checkSelfPermission(CAMERA)==PackageManager.PERMISSION_GRANTED)p.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        else {pending=p;requestPermissions(new String[]{CAMERA},1);}
      }
      public void onPermissionRequestCanceled(PermissionRequest p){if(pending==p)pending=null;}
      public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams params){
        if(file!=null)file.onReceiveValue(null);
        file=cb;
        try{startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),2);}
        catch(android.content.ActivityNotFoundException e){file=null;cb.onReceiveValue(null);}
        return true;
      }
    });
    web.loadUrl("https://"+HOST+"/index.html");
  }
  public void onRequestPermissionsResult(int code,String[] names,int[] results){
    super.onRequestPermissionsResult(code,names,results);
    if(code==3 && gpsCallback!=null){gpsCallback.invoke(gpsOrigin,gpsGranted(),false);gpsCallback=null;}
    if(code==1 && pending!=null){
      if(checkSelfPermission(CAMERA)==PackageManager.PERMISSION_GRANTED)pending.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
      else pending.deny();
      pending=null;
    }
  }
  protected void onActivityResult(int code,int result,Intent data){
    super.onActivityResult(code,result,data);
    if(code==2 && file!=null){
      Uri uri=result==RESULT_OK && data!=null?data.getData():null;
      file.onReceiveValue(uri!=null && "content".equals(uri.getScheme())?new Uri[]{uri}:null);
      file=null;
    }
  }
  protected void onDestroy(){if(file!=null)file.onReceiveValue(null);web.removeCallbacks(batteryReport);web.destroy();super.onDestroy();}
}
