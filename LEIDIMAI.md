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

## „GitHub“

Pirmam talpinimui patogiausia naudoti „GitHub“ atšaką su „Code - OSS“ istorija. Vietinė kopija yra sekli. Tuščiai saugyklai prieš perkeliant istoriją gali reikėti papildomai gauti ankstesnes redakcijas ir „Git LFS“ objektus. Siųsk tik „PO-Code“ šaką ir pasirinktas žymas. Patikrink teises platinti vaizdinius išteklius, priklausomybes ir privatų turinį.

[Patikros](.github/workflows/po-code.yml) vykdomos „macOS“, „Windows“ ir „Linux“ aplinkose. Nuotolinėse patikrose be bandomojo WAV praleidžiami trys garso bandymai. Jos nepatvirtina grafinio lango, sistemos leidimų ir pasirašyto diegimo paketo veikimo. Pradinio projekto automatizacijos saugomos neaktyvios aplanke `.github/upstream`.

Siunčiant versijos žymą tikrinamas jos sutapimas su kodu. Po sėkmingų patikrų [„GitHub CLI“](https://cli.github.com/manual/gh_release_create) sukuria [leidimo juodraštį](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository), kurį dar reikia peržiūrėti. Pakartotinai ta pati versija neperrašoma. Sukūrus nuotolinę saugyklą rekomenduojama įjungti „Actions“, apsaugoti leidimų žymas ir numatytąją šaką, nustatyti privalomas patikras bei įjungti privatų saugumo klaidų pranešimą. Tai projekto rekomendacijos. Saugyklos nuostatos keičiamos atskirai.

Prieš skelbiant diegimo paketus dar reikia juos surinkti, pasirašyti ir išbandyti kiekvienoje operacinėje sistemoje.

## Automatiniai naujinimai

„PO-Code“ naudoja [atskirą naujinimų modulį](extensions/po-code/updates.cjs). Jis skirtas „macOS“, „Windows“ ir „Linux“. Leidimo aprašą patvirtina „Ed25519“ parašas, kiekvieno diegimo paketo turinį – pasirašytame apraše esanti SHA-256 suma ir dydis. Operacinei sistemai skirti programos ir diegiklio parašai tvarkomi atskirai.

### Prieš pirmą platinamą versiją

1. Patvirtink viešai pasiekiamą „GitHub“ leidimų saugyklą. Patikra nenaudoja naudotojo prisijungimo duomenų. Pirminio kodo saugykla ir leidimų saugykla gali būti atskiros. Šiame projekte esantis „GitHub Actions“ scenarijus juodraštį kuria toje pačioje saugykloje, į kurią siunčiama žyma.
2. Saugioje vietoje paruošk šiam produktui atskirą „Ed25519“ raktų porą. Viešasis raktas turi būti SPKI formato PEM. Privatų raktą laikyk saugioje paslapčių saugykloje už projekto ribų. Kitų programų pasirašymo raktai čia nenaudojami.
3. Prieš surinkdamas pirmą platinamą versiją ir kurdamas žymą, nustatyk viešus duomenis. Pakeisk pavyzdžio savininką ir kelią.

```sh
node scripts/po-updates.cjs configure SAVININKAS/PO-Code /saugus/po-code-public.pem
```

Peržiūrėk ir įrašyk [kanalo nuostatas](extensions/po-code/update-channel.json) kartu su versija. Paskelbus leidimą senos programos pasitiki tik jose įrašytu raktu. Raktui pakeisti numatyk pereinamąjį leidimą. Kai adreso ir rakto nėra, vietinė programa naujinimų užklausų nesiunčia.

### Kiekvienam leidimui

Surink, pasirašyk ir patikrink konkrečiai sistemai skirtus diegiklius iš tos pačios redakcijos. Pavadinime nurodyk versiją ir procesoriaus architektūrą (`arm64` arba `x64`). Vienai sistemos ir architektūros porai tinka vienas paketas. „Linux“ leidimui galima rinktis `.deb` arba `.rpm`. Pavyzdyje naudojamas būsimas leidimas 0.2.1 ir privatų raktą skaitantis standartinės įvesties srautas.

```sh
node scripts/po-version.cjs release v0.2.1
node scripts/po-updates.cjs sign \
  /paketai/PO-Code-v0.2.1-darwin-arm64.pkg \
  /paketai/PO-Code-v0.2.1-win32-x64.msi \
  /paketai/PO-Code-v0.2.1-linux-x64.deb < /saugus/po-code-private.pem
```

Komanda patikrina parašą viešuoju raktu ir sukuria `.build/release/v0.2.1/PO-Code-update.json`. Esamo aprašo ji neperrašo. Į tos pačios žymos leidimo juodraštį įkelk šį failą ir visus pasirašant naudotus diegiklius nepakeistais vardais. Automatiškai ruošiamas ZIP skirtas pirminiam kodui. Jo viduje yra tik paveldėtų „Copilot“ bandymų duomenų bazių „Git LFS“ nuorodos. Naujinimo modulis ZIP nediegia.

Patikrink perėjimą iš ankstesnės versijos, diegimo atšaukimą ir naudotojo nuostatų išsaugojimą. Tik paruoštą platinti leidimą pažymėk naujausiu stabiliu leidimu. Tikrinamas adresas `https://github.com/SAVININKAS/PO-Code/releases/latest/download/PO-Code-update.json`. Jo turinys nurodo paketus prie konkrečios žymos. Vėlesni pataisymai gauna naują numerį. Pažeistas failas, netinkamas parašas ar senesnė versija diegimui neperduodami.
