package com.doliglx.ksassist;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.view.View;
import android.view.Window;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Thème clair ou sombre autour de la page : couleur des icônes des barres système et fond
 * derrière elles. Donne aussi à la page le thème du téléphone, et le prévient quand il change.
 */
@CapacitorPlugin(name = "AppTheme")
public class AppThemePlugin extends Plugin {

    private static final String PREFS = "app_theme";
    private static final String KEY_DARK = "dark";
    private static final String KEY_BACKGROUND = "background";
    private static final String KEY_BOTTOM = "bottom";

    @Override
    public void load() {
        // Le thème du dernier lancement, avant même que la page soit prête.
        applyAfterSystemBars();
    }

    @Override
    protected void handleOnConfigurationChanged(Configuration newConfig) {
        super.handleOnConfigurationChanged(newConfig);
        // Le plugin SystemBars vient de remettre son style et son fond de départ.
        applyAfterSystemBars();
        JSObject event = new JSObject();
        event.put("dark", isNight(newConfig));
        notifyListeners("systemThemeChange", event);
    }

    @PluginMethod
    public void system(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("dark", isNight(getActivity().getResources().getConfiguration()));
        call.resolve(ret);
    }

    @PluginMethod
    public void apply(PluginCall call) {
        String background = call.getString("background", "");
        int color;
        int bottom;
        try {
            color = Color.parseColor(background);
            bottom = Color.parseColor(call.getString("bottom", background));
        } catch (IllegalArgumentException | StringIndexOutOfBoundsException e) {
            call.reject("invalid background");
            return;
        }
        prefs().edit().putBoolean(KEY_DARK, Boolean.TRUE.equals(call.getBoolean("dark", true))).putInt(KEY_BACKGROUND, color).putInt(KEY_BOTTOM, bottom).apply();
        applyAfterSystemBars();
        call.resolve();
    }

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static boolean isNight(Configuration config) {
        return (config.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    /** Dans la file du fil principal : passe donc après ce que SystemBars y a déjà mis. */
    private void applyAfterSystemBars() {
        getBridge().executeOnMainThread(() -> {
            if (getActivity() == null) return;
            boolean dark = prefs().getBoolean(KEY_DARK, true);
            int background = prefs().getInt(KEY_BACKGROUND, Color.BLACK);
            Window window = getActivity().getWindow();
            View decor = window.getDecorView();
            WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(window, decor);
            bars.setAppearanceLightStatusBars(!dark);
            bars.setAppearanceLightNavigationBars(!dark);
            // Un dégradé de haut en bas quand les deux couleurs diffèrent : chaque barre prolonge le bord de la page.
            int bottom = prefs().getInt(KEY_BOTTOM, background);
            decor.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[] { background, bottom }));
            if (getBridge().getWebView() != null) getBridge().getWebView().setBackgroundColor(background);
        });
    }
}
