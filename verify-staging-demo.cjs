const {chromium}=require('playwright');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const demo=JSON.parse(fs.readFileSync(process.argv[2],'utf8').replace(/^\uFEFF/,''));

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    for(const [role,account] of Object.entries(demo.accounts)){
      const page=await browser.newPage({ignoreHTTPSErrors:true});
      await page.goto('https://localhost:8443/');
      await page.getByLabel('Email',{exact:true}).fill(account.email);
      await page.getByLabel('Password',{exact:true}).fill(account.password);
      await page.getByRole('button',{name:'Sign in',exact:true}).click();
      if(role==='operator'){
        await page.getByRole('heading',{name:'My assignments'}).waitFor();
        await page.getByRole('heading',{name:demo.shift,exact:true}).waitFor();
        await page.getByRole('heading',{name:demo.route+' · Simulation',exact:true}).waitFor();
        assert.ok(await page.getByTestId('sim-marker').isVisible());
      }else{
        await page.getByRole('heading',{name:'Weekly schedule'}).waitFor();
        const navigation=page.getByRole('navigation',{name:'Portal navigation'});
        await navigation.getByRole('link',{name:'Plans and licenses'}).click();
        await page.getByText('2 member seats · 1 devices per member · expires '+demo.expires,{exact:true}).waitFor();
        if(role==='super_admin')await page.getByRole('button',{name:'Save paid plan'}).waitFor();
        else assert.equal(await page.getByRole('button',{name:'Save paid plan'}).count(),0);
        await navigation.getByRole('link',{name:'Places and routes'}).click();
        await page.getByRole('button',{name:'Preview '+demo.route,exact:true}).click();
        await page.getByRole('heading',{name:demo.route+' · Simulation'}).waitFor();
        await page.reload();
        await page.getByRole('heading',{name:'Places and routes',exact:true}).waitFor();
        await page.evaluate(()=>history.back());
        await page.getByRole('heading',{name:'Plans and licenses',exact:true}).waitFor();
        await page.getByRole('button',{name:'Toggle navigation'}).click();
        assert.equal(await navigation.count(),0);
        await page.getByRole('button',{name:'Toggle navigation'}).click();
        await navigation.getByRole('link',{name:'Schedule'}).waitFor();
      }
      await page.getByRole("navigation",{name:"Portal navigation"}).getByRole("link",{name:"Map view"}).click();
      await page.getByRole("heading",{name:"Map view",exact:true}).waitFor();
      await page.getByRole("region",{name:"Route map"}).locator("select").selectOption({label:demo.route});
      await page.getByRole("img",{name:demo.route+" on the road map"}).waitFor();
      await page.reload();
      await page.getByRole("heading",{name:"Map view",exact:true}).waitFor();
      await page.getByLabel("Profile menu").click();
      await page.getByRole("link",{name:"View profile"}).click();
      await page.getByRole("heading",{name:"Profile",exact:true}).waitFor();
      await page.locator("dd").getByText(account.email,{exact:true}).waitFor();
      await page.setViewportSize({width:390,height:844});
      const menu=page.getByRole("button",{name:"Toggle navigation"});
      await menu.click();
      const drawer=page.getByRole("dialog",{name:"Navigation menu"});
      await drawer.waitFor();
      await page.keyboard.press("Escape");
      await drawer.waitFor({state:"hidden"});
      assert.equal(await menu.evaluate(el=>el===document.activeElement),true);
      await menu.click();
      await drawer.getByRole("link",{name:role==="operator"?"My assignments":"Schedule"}).click();
      await drawer.waitFor({state:"hidden"});
      await page.getByRole("heading",{name:role==="operator"?"My assignments":"Weekly schedule",exact:true}).waitFor();
      await page.getByLabel("Profile menu").click();
      await page.getByRole("button",{name:"Sign out",exact:true}).click();
      await page.getByRole("heading",{name:"Portal sign-in"}).waitFor();
      await page.close();
      console.log('Chrome login verified: '+role);
    }
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
