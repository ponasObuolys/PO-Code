'use strict';

const {themes,configuration}=require('./package.json').contributes;
const setting=configuration.properties['poCode.appearance'];
const labels=new Map(setting.enum.map((key,i)=>[key,setting.enumItemLabels[i]]));
const dark=themes.find(theme=>theme.uiTheme==='vs-dark').id;
const light=themes.find(theme=>theme.uiTheme==='vs').id;
const defaults={
  'workbench.colorTheme':light,
  'workbench.preferredDarkColorTheme':dark,
  'workbench.preferredLightColorTheme':light,
  'window.autoDetectColorScheme':true
};

function registerAppearance(vscode,context){
  const {commands,workspace,window,ConfigurationTarget}=vscode;
  const config=()=>workspace.getConfiguration('poCode');
  const mode=()=>config().get('appearance','system');
  async function set(section,key,value){
    const prefs=workspace.getConfiguration(section);
    if(prefs.inspect(key)?.globalValue!==value)await prefs.update(key,value,ConfigurationTarget.Global);
  }
  async function apply(){
    const choice=mode();
    if(choice==='system'){
      // Let the workbench follow live OS changes, including its high-contrast overrides.
      await set('workbench','preferredDarkColorTheme',dark);
      await set('workbench','preferredLightColorTheme',light);
    }else{
      await set('workbench','colorTheme',choice==='dark'?dark:light);
    }
    await set('window','autoDetectColorScheme',choice==='system');
  }
  let pending=Promise.resolve();
  function sync(){
    pending=pending.then(apply).catch(()=>{
      void window.showWarningMessage('Nepavyko pritaikyti temos. Patikrink, ar galima įrašyti naudotojo nustatymus.');
    });
    return pending;
  }
  async function choose(){
    const selected=mode();
    const options=Array.from(labels,([id,label])=>({id,label,description:id===selected?'✓ Pasirinkta':''}));
    const choice=await window.showQuickPick(options,{title:'PO-Code · Išvaizda',placeHolder:'Pasirink spalvų temą'});
    if(!choice)return;
    if(choice.id===selected)return sync();
    await config().update('appearance',choice.id,ConfigurationTarget.Global);
    return pending;
  }
  context.subscriptions.push(
    commands.registerCommand('poCode.appearance',choose),
    workspace.onDidChangeConfiguration(event=>{
      if(event.affectsConfiguration('poCode.appearance'))void sync();
    })
  );
  // Adopt the new defaults in profiles created by the original light-only launcher.
  const previous=workspace.getConfiguration('workbench').inspect('colorTheme')?.globalValue;
  if(config().inspect('appearance')?.globalValue!==undefined||
      !previous||['Default Light Modern','Light Modern',dark,light].includes(previous))void sync();
  return {choose,label:()=>labels.get(mode())};
}

module.exports={registerAppearance,defaults};
