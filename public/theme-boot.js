(function(){
    try {
      var ls = window.localStorage;
      var pref = ls ? ls.getItem('vx_theme_pref') : null;
      var oldTheme = ls ? ls.getItem('vx_theme') : null;
      var oldAuto = ls ? ls.getItem('vx_theme_auto') : null;
      var darks = {night:1,dark:1,amoled:1,cyber:1,midnight:1,'midnight-rose':1,matrix:1,synthwave:1,sunset:1,forest:1};
      var lights = {day:1,light:1,ios:1};
      if (pref !== 'system' && pref !== 'light' && pref !== 'dark' && pref !== 'schedule') {
        if (oldAuto === 'system') pref = 'system';
        else if (oldAuto === 'schedule') pref = 'schedule';
        else if (oldTheme && lights[oldTheme]) pref = 'light';
        else if (oldTheme && darks[oldTheme]) pref = 'dark';
        else if (oldTheme) pref = 'dark';
        else pref = 'system';
        try { if (ls) ls.setItem('vx_theme_pref', pref); } catch(e){}
      }
      var resolved = 'dark';
      if (pref === 'light') resolved = 'light';
      else if (pref === 'dark') resolved = 'dark';
      else {
        var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
        resolved = (mq && !mq.matches) ? 'light' : 'dark';
        if (pref === 'schedule') {
          var h = (new Date()).getHours();
          resolved = (h >= 20 || h < 7) ? 'dark' : 'light';
        }
      }
      var dataTheme = resolved === 'light' ? 'day' : 'night';
      if (resolved === 'dark' && oldTheme && darks[oldTheme] && oldTheme !== 'night') dataTheme = oldTheme;
      if (resolved === 'light' && oldTheme && lights[oldTheme]) dataTheme = oldTheme;
      var root = document.documentElement;
      root.setAttribute('data-theme', dataTheme);
      root.setAttribute('data-theme-pref', pref);
      root.style.colorScheme = resolved === 'light' ? 'light' : 'dark';
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', resolved === 'light' ? '#F4F6FC' : '#060A14');
    } catch(e) {
      try { document.documentElement.setAttribute('data-theme','night'); document.documentElement.style.colorScheme='dark'; } catch(e2){}
    }
  })();
