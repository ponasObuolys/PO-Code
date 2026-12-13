# „PO-Code“ versijų ir leidimų tvarka

„Git“ saugykla prasideda šiame kataloge. Pradinė darbų šaka yra `po-code`. Adresas `upstream` priklauso pradiniam [„Code - OSS“ projektui](https://github.com/microsoft/vscode), skirtam naujinimams gauti. „PO-Code“ leidimai priklauso atskirai „GitHub“ saugyklai. Prieš pirmą siuntimą patikrink savininką, saugyklos matomumą ir šaką. Į „Microsoft“ saugyklą šių pakeitimų siųsti nereikia.

## Versijos pasirinkimas

Vienintelis programos versijos šaltinis yra `poCodeVersion` faile [product.json](product.json). [package.json](package.json) saugo pagrindinio redaktoriaus versiją plėtinių suderinamumui. Programai taikoma [semantinė versijų numeracija](https://semver.org/). Kol pagrindinis skaitmuo nulis, programa vystoma ir jos sąsajos gali kisti. Šis procesas leidžia tik tris skaitmenų grupes. Bandomosios versijos žymimos „GitHub“ leidimo nuostatose.

| Pakeitimas | Komanda | Pavyzdys |
| --- | --- | --- |
| Klaidos pataisa | `node scripts/po-version.cjs bump patch` | 0.2.0 → 0.2.1 |
| Nauja funkcija | `node scripts/po-version.cjs bump minor` | 0.2.0 → 0.3.0 |
| Pirmasis stabilus leidimas arba nesuderinami stabilios versijos pokyčiai | `node scripts/po-version.cjs bump major` | 0.2.0 → 1.0.0 |

1. [Žurnalo](CHANGELOG.md) skiltyje „Dar neišleista“ įrašyk naudotojui svarbius pakeitimus ir apribojimus. Pasirink vieną lentelės komandą. Ji atnaujina programos ir plėtinio versijas, perkelia aprašą į naują skiltį ir prideda Vilniaus datą.
2. Paleisk `node scripts/po-version.cjs check`, surink programą ir atlik [bandymus](PO-CODE.md). Įrašyk pakeitimus į „Git“. Naujam leidimui sukurk naują anotuotą žymą, pvz., `git tag -a v0.2.1 -m "PO-Code 0.2.1"`. Senų žymų neperkelk.
3. Vietoje patikrink tos žymos paketą, pvz., `node scripts/po-version.cjs release v0.2.1`. Reikalinga švari darbo kopija ir žyma ties dabartine redakcija. Rezultatas yra pirminio kodo ZIP, SHA-256 suma ir aprašas aplanke `.build/release/v0.2.1/`. Tai pirminis kodas. Naudotojo profilio, modelio, garso įrašų ir privačios POW saugyklos archyve neturi būti.
4. Siuntimo peržiūroje patikrink įrašus, tikslinę saugyklą ir šaką. Programos siuntimo mygtukas siunčia tik šaką. Žyma siunčiama atskirai po patvirtinimo. Leidimo publikavimas yra atskiras sprendimas.

## Versijų aprašymai

[CHANGELOG.md](CHANGELOG.md) yra bendras programos ir „GitHub“ leidimo aprašymų šaltinis. Skiltyje „Dar neišleista“ pakeitimus grupuok trečio lygio antraštėmis. Leidžiamos grupės „Naujos funkcijos“, „Patobulinimai“, „Klaidų pataisymai“, „Saugumo pataisymai“, „Saugumas“ ir „Pastabos“. Kiekvieną punktą rašyk paprastu tekstu vienoje eilutėje. Tuščias grupes praleisk.

```markdown
## Dar neišleista

### Patobulinimai

- Dabar gali peržiūrėti versijų istoriją be interneto.
```

Komanda `check` patikrina visų versijų numerius, eiliškumą, datas ir grupes. Diegiklis įtraukia visą žurnalą. Programa praleidžia skiltį „Dar neišleista“. Naujausios versijos skiltis patenka į „GitHub“ leidimo juodraštį ir pasirašytą `PO-Code-update.json` lauką `notes`. Visas naujinimo failas turi tilpti į 64 KiB. Senesni naujinimai be šio lauko veikia be peržiūros.

## „GitHub“

„origin“ yra [ponasObuolys/PO-Code](https://github.com/ponasObuolys/PO-Code). Į ją siunčiama „po-code“ šaka ir patvirtintos žymos. „upstream“ skirtas tik pradinio projekto naujienoms gauti.

[Patikros](.github/workflows/po-code.yml) vykdomos „macOS“, „Windows“ ir „Linux“ aplinkose. Nuotolinėse patikrose be bandomojo WAV praleidžiami trys garso bandymai. Jos nepatvirtina grafinio lango, sistemos leidimų ir pasirašyto diegimo paketo veikimo. Pradinio projekto automatizacijos saugomos neaktyvios aplanke `.github/upstream`.

Siunčiant versijos žymą tikrinamas jos sutapimas su kodu. Po sėkmingų patikrų [„GitHub CLI“](https://cli.github.com/manual/gh_release_create) sukuria [leidimo juodraštį](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository), kurį dar reikia peržiūrėti. Pakartotinai ta pati versija neperrašoma. Sukūrus nuotolinę saugyklą rekomenduojama įjungti „Actions“, apsaugoti leidimų žymas ir numatytąją šaką, nustatyti privalomas patikras bei įjungti privatų saugumo klaidų pranešimą. Tai projekto rekomendacijos. Saugyklos nuostatos keičiamos atskirai.

Prieš skelbiant diegimo paketus dar reikia juos surinkti, pasirašyti ir išbandyti kiekvienoje operacinėje sistemoje.

## Automatiniai naujinimai

„PO-Code“ naudoja [atskirą naujinimų modulį](extensions/po-code/updates.cjs). Jis skirtas „macOS“, „Windows“ ir „Linux“. Leidimo aprašą patvirtina „Ed25519“ parašas, kiekvieno diegimo paketo turinį – pasirašytame apraše esanti SHA-256 suma ir dydis. Operacinei sistemai skirti programos ir diegiklio parašai tvarkomi atskirai.

### Diegikliai

Paruošus švarią pažymėtos redakcijos kopiją ir [priklausomybes](PO-CODE.md#surinkimas), komandos vykdomos kiekvienoje tikslinėje sistemoje. „Windows“ reikia „WiX“ 5.0.2 su tos pačios versijos „WixToolset.Bal.wixext“, „Linux“ – „dpkg-deb“, „rpmbuild“ ir „cpio“, o „Mac“ – „Xcode“ komandų eilutės įrankių. Įtraukiama šiai sistemai skirta „Node.js“ vykdymo aplinka ir patikrintas „LIEPA-3“ modelis.

| Sistema | Svetainės failas | Naujinimas |
| --- | --- | --- |
| „Mac“ su „Apple“ lustu | DMG su programa ir nuoroda į „Applications“ | PKG |
| „Windows“ x64 | EXE su įtrauktu MSI | EXE, ankstesnėms versijoms MSI |
| „Debian“ ir „Ubuntu“ x64 | DEB | DEB |
| „Fedora“ x64 | RPM | RPM |

Prieš skelbdamas patikrink visus šešis failus. Su įprastais platformos raktais lieka PKG, MSI ir DEB. DMG, EXE ir RPM raktai apraše papildomi atitinkamai `-dmg`, `-exe` ir `-rpm`. RPM pakete esanti žyma `resources/app/po-rpm` leidžia programai parinkti tinkamą kito naujinimo formatą.

```sh
pnpm run electron
pnpm run gulp copy-codicons compile-api-proposal-names compile-extension-point-names transpile-extensions compile-extension-media
node build/next/index.ts bundle --target desktop --out out-po-code --minify --nls
node extensions/po-code/voice.cjs --install
node scripts/po-package.mjs
```

[Diegiklių scenarijų](.github/workflows/po-package.yml) paleisk šakoje `po-code` jau sukūręs juodraštį. Lauke `tag` įrašyk žymą (pvz., `v0.3.0`). Scenarijus paima kodą iš nurodytos žymos ir žurnale parodo jo redakciją. Parametras `platforms` leidžia pasirinkti sistemas. Scenarijus įkelia failus tik į juodraštį, esamų paketų neperrašo ir leidimo nepaskelbia. Tikrink, ar su pasirinkta žyma susietas tikslus surinkimo įrašas. Prieš pasirašant atsisiųstus diegiklius palygink su surinkimo žurnaluose nurodytomis SHA-256 sumomis. Bandomasis „Mac“ parašas yra vietinis. Viešam leidimui suplanuok „Apple Developer ID“ parašus, notaro patikrą ir „Windows“ leidėjo parašą.

### Naujinimų parašas

[Kanalo nuostatose](extensions/po-code/update-channel.json) yra „GitHub“ saugykla ir viešasis „Ed25519“ raktas. Privatusis raktas sukurtas leidėjo „Mac“ raktinėje. Jo nėra nei šaltiniuose, nei „GitHub Actions“. Prieš keičiant kompiuterį suplanuok saugų rakto perkėlimą arba ankstesniu raktu patvirtintą pereinamąjį leidimą. Jei rakto nėra, pasirašymas sustoja. Naujo rakto kūrimas nepakeičia anksčiau įdiegtų programų pasitikėjimo.

Pasirašymui naudok patikrintą vietinę priemonę `.build/po-key`. Ją galima sukompiliuoti komanda `swiftc -O scripts/po-key.swift -o .build/po-key`. Komanda `.build/po-key public` parodo tik viešąją dalį. Prieš pasirašant turi sutapti žyma, versija, švari darbo kopija ir visų tikslinių sistemų paketai. Pavyzdys skirtas 0.6.0.

```sh
node scripts/po-version.cjs release v0.6.0
node scripts/po-updates.cjs sign-keychain .build/release/v0.6.0/PO-Code-v0.6.0-*.{dmg,pkg,exe,msi,deb,rpm}
```

Pasirašytas failas `.build/release/v0.6.0/PO-Code-update.json` turi būti įkeltas į tą patį juodraštį kaip diegikliai. Peržiūrėk aprašą, patikrink failų vientisumą ir naujinimą iš ankstesnės versijos. Tik paskelbus stabilų leidimą programa jį ras adresu [PO-Code-update.json](https://github.com/ponasObuolys/PO-Code/releases/latest/download/PO-Code-update.json). Paskelbimui reikia atskiro patvirtinimo.
