# „PO-Code“ pakeitimai

## Dar neišleista

## 0.6.1 – 2026-12-19

### Klaidų pataisymai

- Windows sistemoje dabar gali pasirinkti per npm įdiegtus Codex ir Gemini CLI. Anksčiau PO-Code ieškojo tik .exe failų, todėl agentų sąraše kartais galėjai pasirinkti tik Claude Code.
- PO-Code iš naujo ieško trūkstamų agentų, kai grįžti į programos langą arba atveri naują pokalbį. Ankstesnėse kortelėse lieka tavo juodraščiai ir pasirinkti agentai.

### Pastabos

- PO-Code reikia agento komandų eilutės įrankio. Gemini veikia terminale.
- Tai bandomoji versija. Apple dar nepatvirtino programos, o Windows diegiklis neturi leidėjo parašo.

## 0.6.0 – 2026-12-13

### Naujos funkcijos

- „Mac“ su „Apple“ lustu skirta DMG disko atvaizdo rinkmena. Atverk ją ir nutempk „PO-Code“ į „Applications“ aplanką.
- „Windows“ x64 naudotojai gali paleisti EXE diegiklį. „Linux“ x64 naudotojai gali rinktis DEB („Debian“, „Ubuntu“) arba RPM („Fedora“).

### Patobulinimai

- Svetainėje pasirinkus sistemą galima tiesiogiai atsisiųsti jai skirtą failą ir peržiūrėti SHA-256 kontrolinę sumą.

### Pastabos

- Tai bandomoji versija. „Apple“ nėra patvirtinusi programos. „Windows“ diegiklis neturi leidėjo sertifikato. Sistema gali įspėti arba neleisti paleisti programos.

## 0.5.0 – 2026-12-13

### Naujos funkcijos

- Spustelėk „PO-Code“ → „Išvaizda“ ir pasirink „Pagal sistemą“, „Tamsi“ arba „Šviesi“. Tema keičiasi visoje programoje ir išlieka ją paleidus iš naujo.
- Po atnaujinimo langas „Kas naujo?“ parodo, kas pasikeitė. Kiekvienai versijai jis atsiveria vieną kartą.
- Spustelėk „PO-Code“ pavadinimą ir pasirink „Versijų istorija“. Visus ankstesnių versijų aprašymus gali skaityti ir be interneto.
- Gavęs pranešimą apie naujinimą, pasirink „Peržiūrėti pakeitimus“. Perskaitęs aprašymą gali įdiegti naujinimą arba jį atidėti.

### Saugumas

- Programa patikrina naujos versijos aprašymo ir diegiklio duomenų parašą. Vien peržiūrint aprašymą diegiklis neatsisiunčiamas.

## 0.4.0 – 2026-12-13

### Naujos funkcijos

- Atvėrus patikimą projektą „PO-Code“ automatiškai aptinka ir įjungia įdiegtą „Ponas Obuolys Workflow“. Žalias mygtukas su varnele rodo, kad POW įjungtas. Programa įsimena, jei išjungi POW šiame projekte.
- Jei POW nerastas, paspaudęs „POW“ gali pasirinkti „Įsigyti POW“ arba „Jau turiu POW“. Be POW gali toliau programuoti ir diktuoti lietuviškai.

## 0.3.1 – 2026-12-13

### Naujos funkcijos

- „Naujas pokalbis“ (+) atveria atskirą kortelę. Ankstesnės kortelės pokalbis ir juodraštis lieka vietoje.

### Patobulinimai

- Dar kartą spustelėjus „Failai“, „Pakeitimai“ arba „Terminalas“, atvertas skydelis užsiveria. Terminalas veikia ir be projekto aplanko.
- Programa paaiškina, kai trūksta užduoties ar neparuošta pakeitimų. Patikslinti lietuviški failų ir versijų valdymo skydelių tekstai.

### Klaidų pataisymai

- Tiesiogiai iš „Finder“ ar „Dock“ paleista „Mac“ kūrimo versija atveria „PO-Code“ darbo vietą.

## 0.3.0 – 2026-12-12

### Naujos funkcijos

- „PO-Code“ prijungta prie viešos „ponasObuolys/PO-Code“ saugyklos.
- Diegimo paketuose yra redaktorius, lietuviška sąsaja ir vietinis „LIEPA-3“ atpažintuvas. Atskirai diegti „Node.js“ nereikia. „Git“ ir norimus agentus įsidiek atskirai.
- Diegiklių formatai – „macOS“ PKG, „Windows“ MSI ir „Linux“ DEB.

### Saugumas

- Naujinimų aprašus patvirtina atskiras „Ed25519“ raktas.
- Tai bandomoji versija. Operacinių sistemų leidėjo sertifikatų ir „Apple“ notaro patvirtinimo dar nėra.

## 0.2.0 – 2026-12-12

### Naujos funkcijos

- Lietuviškai pateikiami pagrindinis langas, programos meniu, failų ir versijų valdymo skydeliai, terminalo komandos ir darbo srities patikimumo pasirinkimai. Dalis paveldėtų tekstų išversta automatiškai.
- Paspaudus programos pavadinimą atsiveria naujinimų nuostatos. Parengta kasdienė patikra, leidimo parašo ir paketo kontrolinės sumos tikrinimas. Vietinė versija dar neprijungta prie leidimų saugyklos.

### Patobulinimai

- Mygtukai „Įrašyti pakeitimus“ ir „Siųsti į „GitHub““ atskiria vietinį įrašą nuo siuntimo.
- Programos versija matoma šalia pavadinimo ir lange „Apie“. Pridėtos versijų, kalbos ir leidimo patikros.

### Saugumo pataisymai

- Mikrofoną atveria „PO-Code“. Atleidus mygtuką garsas perduodamas vietiniam atpažinimo moduliui. Praradus lango fokusą įrašymas atšaukiamas.

### Pastabos

- Tai kūrimo versija. Bandyta „macOS“ su imituotu mikrofonu. Tikras leidimo langas ir kitos operacinės sistemos dar nepatikrinti.

## 0.1.0 – 2026-12-12

### Naujos funkcijos

- Pirmoji vietinė kūrimo versija. Pridėtas „Pono Obuolio“ ženklas, pokalbis su agentu, POW pasirinkimas, „LIEPA-3“ diktavimas, terminalas ir siuntimo į „GitHub“ peržiūra.

### Pastabos

- Ši versija neturėjo atskiros „Git“ žymos.
