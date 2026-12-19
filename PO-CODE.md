# PO-Code

Bandomoji programa, pagrįsta „Code - OSS“ 1.150.0. „PO-Code“ langą kuria integruotas plėtinys [extensions/po-code](extensions/po-code). Programos nustatymai atskirti nuo įprasto „VS Code“. Diegimo paketas turi savo vykdymo aplinką ir vietinį kalbos modelį. Darbui su saugyklomis įsidiek „Git“, o AI užduotims – norimą klientą.

## Pirmas darbas

1. Atverk projekto aplanką. Jei projektas tavo ir žinai, kas jame yra, patvirtink jo patikimumą. Nežinomus projektus gali naršyti ribotu režimu.
2. Pasirink Claude Code arba Codex. Norėdamas prisijungti, spustelėk "Agento terminalas". PO-Code neprašo paskyrų slaptažodžių.
3. **Aptarti** pateikia tekstą pasirinktam klientui planavimo arba skaitymo režimu. Paskutinės pokalbio žinutės įtraukiamos į kitą užklausą. Keisdamas agentą pradedi naują pokalbį. Pokalbis saugomas lange iki jo uždarymo. **Kurti** atveria interaktyvų agentą terminalo kortelėje su įvesta užduotimi. Užduoties tekstas perduodamas kaip paleidimo argumentas, tad nerašyk jame slaptažodžių ar raktų.
4. Gemini gali rinktis, kai kompiuteryje veikia komanda `agy` arba `gemini`. Spustelėjus "Kurti", PO-Code atveria terminalą ir nukopijuoja užduotį į iškarpinę. Įklijuok ją terminale.
5. Uždarytą „PO-Code“ kortelę sugrąžina ⌘⌥P („Mac“) arba Ctrl+Alt+P. Komandų paieškoje taip pat yra „PO-Code: Atverti darbo vietą“.

Mygtukas **+ Naujas pokalbis** atveria kitą kortelę. Kiekvienoje kortelėje gali turėti atskirą juodraštį, pokalbį ir agentą. Norėdamas tęsti ankstesnį pokalbį, pasirink jo kortelę viršuje. Uždarius kortelę jos pokalbis neišsaugomas. „Failai“, „Pakeitimai“ ir „Terminalas“ paslepia arba vėl parodo atitinkamą skydelį. Terminalą gali atverti ir nepasirinkęs projekto.

## Jei agento pasirinkti nepavyksta

PO-Code reikia komandų eilutės įrankio. Atverk naują terminalą ir patikrink, ar komanda `codex --version`, `gemini --version`, `agy --version` arba `claude --version` parodo tavo pasirinkto įrankio versiją. Vien grafinės programos ar redaktoriaus plėtinio gali nepakakti.

Įdiegęs įrankį grįžk į PO-Code langą arba atverk naują pokalbį. Programa vėl ieškos trūkstamų agentų. Windows sistemoje PO-Code taip pat tikrina įprastą npm aplanką `%APPDATA%\npm` ir Codex diegimo aplanką `%LOCALAPPDATA%\Programs\OpenAI\Codex\bin`. Jei įrankį įdiegei kitur ir pakeitei `PATH`, visiškai užverk PO-Code ir paleisk iš naujo.

## Kalbėjimas

Diktavimas veikia be POW. Laikyk mikrofono mygtuką arba Alt ir tarpą, kol kalbi. „Mac“ klavišas Alt vadinamas Option. Palauk, kol pasirodys „Klausau“. Atleidus mygtuką iki minutės trukmės frazė atpažįstama vietoje. Praradus lango fokusą įrašymas atšaukiamas. Pirmą kartą sistema gali prašyti leidimo naudoti mikrofoną. „Mac“ kompiuteryje paleisk per „PO-Code.app“. Leidimo šiai versijai turi prašyti „PO-Code“. Jei atveriant leidimų langą įrašymas nutrūko, suteikęs leidimą dar kartą nuspausk mikrofono mygtuką.

Galimos komandos „Atidaryk projektą“, „Parodyk failus“, „Parodyk pakeitimus“, „Atidaryk terminalą“ ir „Parodyk siuntimo santrauką“. Kitas tekstas įterpiamas į užduoties lauką. Tekstas perduodamas AI klientui tik pateikus užduotį. Balso modulio internetinio atpažinimo šioje versijoje nėra.

Padiktavęs užduotį, patikrink juodraštį. Atskirai pasakyk „Aptark užduotį“, kad perduotum jo tekstą „Claude Code“ arba „Codex“. „Sustabdyk aptarimą“ nutraukia užklausą. „Patvirtinu planą“ pradeda darbą tik tada, kai jau rodomas POW plano patvirtinimo mygtukas ir užduoties laukas tuščias.

Be mikrofono galima išbandyti per F1 pasirinkus „PO-Code: Atpažinti lietuvišką WAV įrašą“. Iki 16 MB ir 60 sekundžių trukmės WAV garso failo tekstas įrašomas kaip juodraštis. Failo komandos nevykdomos.

Naudojamas [VDU „LIEPA-3“ Zipformer-CTC v01](https://huggingface.co/vdu-liepa3/liepa3.zipformer-ctc.v01), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Vietiniame modelio kataloge laikomi nepakeisti „model.int8.onnx“ ir „tokens.txt“. Atpažinimą vykdo „sherpa-onnx“, garsą įrašo pats „PO-Code“ langas. Vietinis atpažinimo procesas nevaldo mikrofono.

## POW ir pakeitimai

Patikimame vietiniame projekte „PO-Code“ automatiškai įjungia rastą „Ponas Obuolys Workflow“ (POW). Žalias mygtukas su varnele rodo, kad POW veikia. Spustelėk jį, jei nori išjungti POW šiame projekte. Šį pasirinkimą programa įsimena. „Gemini“ terminalas veikia be POW.

Programa patikrina anksčiau pasirinktą aplanką, nuostatą `poCode.powPath` ir „Claude Code“ bei „Codex“ įskiepių katalogus (`~/.claude`, `~/.codex` arba `CLAUDE_CONFIG_DIR`, `CODEX_HOME`). Pirmiausia ieško pasirinkto agento įskiepio. Jei yra kelios jo versijos, renkasi naujausią tinkamą. Projekto failuose POW neieško.

Jeigu POW nerastas, paspausk **POW**. **Įsigyti POW** naršyklėje atvers [įsigijimo puslapį](https://ponasobuolys.lt/irankiai/ponas-obuolys-workflow). **Jau turiu POW** pakartos paiešką ir prireikus leis pasirinkti patikimą pagrindinį įskiepio aplanką. Prieš atveriant projektą pasirinktas aplankas įsimenamas visiems patikimiems projektams, o atvėrus projektą pasirinkimas galioja tam projektui. POW failai su programa neplatinami.

POW režimu agento prašoma naudoti reikalavimų rengimo instrukcijas, klausti po vieną klausimą ir pateikti planą. Planui prasidėjus žodžiu „PLANAS“ po patikslinimo pasirodo mygtukas „Patvirtinti planą ir kurti“. Vykdymas tęsiamas agento terminale. Tai dar negarantuoja, kad projekte įdiegtos visos POW patikros.

Pakeitimų skydelyje pažymėk failus, kuriuos nori įrašyti. „Įrašyti pakeitimus“ sukuria vietinį įrašą. Siuntimo mygtukas parodo įrašus, failus, „GitHub“ saugyklą ir tikslinę šaką pagal vietinę šakos kopiją. Jei jos nėra, peržiūroje pateikiama visa istorija. Patvirtink mygtuku arba pasakyk „Patvirtinu siuntimą“. Atšaukti galima mygtuku „Nesiųsti“ arba pasakius „Dar nesiųsk“. Pasikeitus peržiūrėtiems įrašams arba šakai reikės naujo patvirtinimo. Ši apsauga taikoma „PO-Code“ mygtukui ir balso komandai. Atskiri terminalo, kitų redaktoriaus komandų ar agentų veiksmai jos nepereina.

## Surinkimas

Pradėk šiame kataloge. Reikalinga „Node.js“ 24 versija, ne senesnė nei nurodyta [nvmrc](.nvmrc), ir „pnpm“ iš [package.json](package.json). Naudok [oficialias platformos paruošimo instrukcijas](https://github.com/microsoft/vscode/wiki/How-to-Contribute#prerequisites).

```sh
pnpm install --frozen-lockfile
pnpm run electron
pnpm run build-fast --client-only
pnpm run gulp copy-codicons compile-api-proposal-names compile-extension-point-names transpile-extensions compile-extension-media
node extensions/po-code/voice.cjs --install
node scripts/po-code.cjs
```

Balso modelis atsisiunčiamas į `.build/liepa`, jo failų SHA-256 sumos tikrinamos. Profilis kuriamas `.build/po-profile`. Galima paleisti su vienu projekto keliu kaip argumentu. „Mac“ kompiuteryje `pnpm run electron` taip pat parengia paleidiklį `.build/PO-Code.app` ir tiesioginio paleidimo failus kūrimo programai. Jei jau turi ankstesnę kūrimo aplinką, juos atnaujinsi komanda `node scripts/po-version.cjs mac`. Kūrimo versijai reikia sukompiliuoto projekto.

```sh
node --test extensions/po-code/test/project.test.cjs extensions/po-code/test/release.test.cjs extensions/po-code/test/updates.test.cjs
```

Garso testams aplinkos kintamajame `PO_TEST_WAV` nurodyk absoliutų 16 kHz vieno kanalo WAV kelią su fraze „Parodyk pakeitimus. Atidaryk failus.“. Be jo trys garso testai praleidžiami. Testai tikrina siuntimo ir naujinimų logiką nesiųsdami duomenų į „GitHub“.

Kai modelis įdiegtas ir nustatytas `PO_TEST_WAV`, komanda `node scripts/po-smoke.cjs` atveria atskirą bandomąjį langą. Ji tikrina pavadinimą, lietuviškus mygtukus, naujinimų meniu, diktavimą ir atmestą leidimą. Naudojamas imituotas mikrofonas. Bandymo metu palik langą aktyvų. Ekrano nuotraukas ir bandomąjį profilį rasi komandos išvestyje nurodytame `.build` poaplankyje.

Mygtukų bandymas `node scripts/po-controls.cjs` naudoja „Playwright“ naršyklę „Chromium“. Jis tikrina tikrą skydelį ir jo komandų apdorojimą su imituotais agentais, sistemos dialogais ir „Git“. Komanda `PO_TEST_DIRECT=1 node scripts/po-smoke.cjs` su nustatytu `PO_TEST_WAV` patikrina tiesioginį paleidimą „Mac“ kompiuteryje be projekto ir be paleidiklio argumentų.

## Versijos

[Leidimų tvarka](LEIDIMAI.md) · [Pakeitimų žurnalas](CHANGELOG.md) · [Vertimų ir komponentų šaltiniai](resources/po-code/NOTICE.md)

## Išvaizda ir versijų istorija

Spustelėk **PO-Code** viršutiniame kairiajame kampe arba paspausk F1 ir pasirink „PO-Code: Nustatymai“.

- **Išvaizda** keičia pokalbio, redaktoriaus, skydelių ir terminalo spalvas. Numatytasis režimas **Pagal sistemą** prisitaiko prie kompiuterio temos. Pasirinkus **Tamsi** arba **Šviesi**, tema išlieka ir kitą kartą paleidus programą.
- **Kas naujo?** rodo įdiegtos versijos pakeitimus. Atnaujinus programą šis langas atsiveria vieną kartą. Pirmą kartą naudojant naują profilį jis lieka užvertas.
- **Versijų istorija** leidžia pasirinkti versiją ir be interneto perskaityti jos aprašymą. Visus įrašus taip pat rasi [„GitHub“ pakeitimų žurnale](CHANGELOG.md).

## Naujinimai

Programa kartą per parą tikrina, ar yra naujesnė versija. Nustatymuose gali išjungti automatinę patikrą arba pasirinkti **Ieškoti naujinimų**.

Gavęs pasiūlymą atnaujinti programą, pasirink **Peržiūrėti pakeitimus**. Programa parodys pasirašytą naujos versijos aprašymą, jei jis pridėtas prie leidimo. Pasirinkus **Vėliau** arba užvėrus langą, diegiklis neatsisiunčiamas. Pasirinkus **Atsisiųsti ir diegti**, programa atsisiunčia failą, patikrina jo dydį bei kontrolinę sumą ir atveria sistemos diegiklį.

Nuo 0.3.0 naudojamas [„PO-Code“ leidimų kanalas](https://github.com/ponasObuolys/PO-Code/releases). Kol yra tik juodraštis, programa nesiūlo diegti naujinimo. [Leidimų tvarka](LEIDIMAI.md#automatiniai-naujinimai).

## Būsena

Bandyta „macOS“ su „Apple Silicon“. Dar reikia patikrinti „Windows“, „Linux“, įrašymą tikru mikrofonu, tiesioginius AI atsakymus ir visą POW eigą, įskaitant patikrų galiojimą. Sąsajos vertimai parengti ranka ir automatiniu būdu. Dar reikia peržiūrėti retesnius pranešimus. Operacinės sistemos langai, kitų gamintojų programų išvestis, projektų failų vardai ir šakos išlaiko savo kalbą. Viešam platinimui dar reikia leidėjo sertifikatų ir naujinimo iš ankstesnės versijos bandymo.

Programos personažas yra naudotojo pateiktas „Ponas Obuolys“ logotipas. „Mac“ komanda `node scripts/po-icons.cjs` parengia ICNS, ICO ir sąsajos PNG iš [originalo](resources/linux/code.png).
