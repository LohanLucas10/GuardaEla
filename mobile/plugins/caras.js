const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod, withXcodeProject, AndroidConfig, IOSConfig } = require('expo/config-plugins');

// As três caras do app na tela do celular. O módulo em modules/disfarce escolhe qual aparece.
const CARAS = { nenhum: 'GuardaEla', doces: 'Dona Nina', restaurante: 'Cantina' };

const android = (config) =>
  withAndroidManifest(config, (c) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults);
    const tela = AndroidConfig.Manifest.getMainActivityOrThrow(c.modResults);
    const abre = (f) => (f.category ?? []).some((k) => k.$['android:name'] === 'android.intent.category.LAUNCHER');
    tela['intent-filter'] = (tela['intent-filter'] ?? []).filter((f) => !abre(f));
    app['activity-alias'] = Object.entries(CARAS).map(([chave, nome]) => ({
      $: {
        'android:name': `.Cara_${chave}`,
        'android:targetActivity': '.MainActivity',
        'android:enabled': String(chave === 'nenhum'),
        'android:exported': 'true',
        'android:label': nome,
        'android:icon': `@mipmap/cara_${chave}`,
      },
      'intent-filter': [{ action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }], category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }] }],
    }));
    return c;
  });

const ios = (config) => {
  config = withDangerousMod(config, ['ios', (c) => {
    const raiz = c.modRequest.projectRoot;
    const catalogo = path.join(IOSConfig.Paths.getSourceRoot(raiz), 'Images.xcassets');
    for (const chave of ['doces', 'restaurante']) {
      const pasta = path.join(catalogo, `${chave}.appiconset`);
      fs.mkdirSync(pasta, { recursive: true });
      fs.copyFileSync(path.join(raiz, `assets/icones/${chave}.png`), path.join(pasta, 'icone.png'));
      fs.writeFileSync(path.join(pasta, 'Contents.json'), JSON.stringify({ images: [{ filename: 'icone.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }], info: { author: 'expo', version: 1 } }));
    }
    return c;
  }]);
  return withXcodeProject(config, (c) => {
    for (const x of Object.values(c.modResults.pbxXCBuildConfigurationSection())) {
      if (x.buildSettings?.PRODUCT_BUNDLE_IDENTIFIER) x.buildSettings.ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES = '"doces restaurante"';
    }
    return c;
  });
};

module.exports = (config) => ios(android(config));
