# Studiul algoritmilor SecFlow

Datele complete sunt în `research/results/algorithm_study.json`. Pentru a le reproduce:

```bash
uv run python -m research.algorithm_study
```

Durează aproximativ 45 de secunde și nu modifică nimic din aplicație.

## Protocol

- Fiecare alegere (praguri, ponderi, varianta LOF) se face **doar pe validare** (zilele 71–80, 100 de fraude).
- **Testul** (zilele 81–100, 200 de fraude) se folosește doar ca să raportăm configurația aleasă.
- Decizia folosește doar modelul și regulile, fără dovezile de securitate, la fel ca la căutarea pragurilor din `ml/training.py`. Așa, diferențele vin doar din algoritmi.
- Pentru fiecare configurație, pragurile Verify/Block sunt recăutate cu aceleași constrângeri: Verify ≤ 5%, blocări greșite ≤ 0,1% și nicio blocare greșită pe validare.

## 1. Fiecare algoritm singur

Calitatea clasamentului, măsurată pe test. AP = average precision. Rata de bază a fraudei e 1%, deci un AP de 0,01 înseamnă o ordonare la întâmplare.

| Componentă | AP test | ROC AUC test |
|---|---:|---:|
| Isolation Forest | 0,243 | 0,927 |
| LOF (actual: 20 de caracteristici, k = 50) | **0,012** | 0,558 |
| DBSCAN (actual: binar 0/1) | 0,038 | 0,701 |
| Reguli | 0,496 | 0,967 |

## 2. Ablation: ce aduce fiecare componentă

Măsurat pe test, după ce pragurile au fost recăutate pentru fiecare configurație.

| Configurație | Recall V+B | Precizie | Rată Verify | Blocări (greșite) | AP |
|---|---:|---:|---:|---:|---:|
| **Actual** 0,35/0,25/0,10/0,30 | 65,5% | 11,3% | 5,78% | 3 (0) | 0,343 |
| Fără IF | 59,0% | 11,2% | 5,27% | 3 (0) | 0,319 |
| Fără LOF | 66,5% | 15,7% | 4,13% | 19 (0) | 0,486 |
| Fără DBSCAN | 64,0% | 9,8% | 6,54% | 3 (0) | 0,370 |
| Fără reguli (doar algoritmii) | ținta de 5% e imposibilă | | | | 0,051 |
| Doar reguli | 63,0% | 24,8% | 2,45% | 18 (0) | 0,493 |

Concluzii:

- **Isolation Forest e algoritmul care contează.** Scos din sistem, recall-ul scade cu 6,5 puncte.
- **LOF, în forma actuală, strică rezultatul.** Scos din sistem, toate metricile se îmbunătățesc. Cu 25% din pondere, el adaugă de fapt zgomot.
- **Algoritmii singuri nu pot respecta ținta de 5% Verify.** Regulile fac cea mai mare parte din muncă.

## 3. De ce e slab LOF și cum se repară

- Doar 5 din cele 20 de caracteristici au semnal real: abaterea sumei, raportul față de maxim, vechimea beneficiarului, vechimea dispozitivului și beneficiarul nou. Celelalte 15 „diluează” distanțele, iar LOF se bazează în întregime pe distanțe.
- Cu doar 50 de vecini, LOF vede zgomot local, nu tipare.

| Variantă LOF | AP validare |
|---|---:|
| 20 de caracteristici, k = 50 (actual) | 0,025 |
| 20 de caracteristici, k = 1000 | 0,094 |
| **8 caracteristici comportamentale, k = 500** | **0,127** (test: 0,136) |

**Rezultat: LOF devine de aproximativ 11 ori mai bun pe test** (AP 0,012 → 0,136).

## 4. DBSCAN gradual în loc de binar

În loc de 0 sau 1, scorul devine percentila distanței până la cel mai apropiat nucleu, calculată pe perioada de calibrare. **AP pe test crește de aproximativ 3 ori** (0,038 → 0,111), iar ROC AUC crește de la 0,70 la 0,81.

## 5. Optimizarea ponderilor

Căutarea s-a făcut pe validare, pe o grilă cu pas de 0,05, cu obiectivul „recall maxim la cel mult 5% plăți semnalate”. Ponderea finală e media celor mai bune 20 de configurații, ca alegerea să nu depindă de un singur câștigător.

| Configurație | Ponderi IF/LOF/DB/Reguli | Recall V+B | Precizie | Rată Verify | Blocări (greșite) | AP |
|---|---|---:|---:|---:|---:|---:|
| Actual | 0,35/0,25/0,10/0,30 | 65,5% | 11,3% | 5,78% ❌ | 3 (0) | 0,343 |
| Ponderi libere | 0,17/0,03/0,00/0,80 | 74,0% | 16,2% | 4,49% ✅ | 18 (0) | 0,510 |
| **Algoritmi îmbunătățiți, fiecare ≥ 0,10** | **0,24/0,11/0,13/0,53** | **71,0%** | **16,8%** | **4,11% ✅** | **26 (0)** | **0,517** |

Recomandăm ultima variantă pentru un proiect care studiază trei algoritmi:

- toți trei rămân în decizie, cu o contribuție măsurabilă;
- ținta de 5% Verify e atinsă pe test;
- precizia crește cu aproximativ 50%;
- blocările corecte cresc de la 3 la 26, fără nicio blocare greșită.

Recall pe tip de fraudă (test):

| Scenariu | Actual | Îmbunătățit (≥ 0,10) |
|---|---:|---:|
| account_takeover | 75,0% | 72,5% |
| coordinated | 92,5% | 97,5% |
| mule_flow | 77,5% | 90,0% |
| social_engineering | 17,5% | 27,5% |
| velocity | 65,0% | 67,5% |

## Limitări, de spus cinstit în lucrare

- **Riscul de circularitate.** Generatorul de date și regulile au fost probabil scrise de același autor, cu cunoștința scenariilor. De aceea regulile excelează pe aceste date. Pe fraude reale, necunoscute, algoritmii nesupravegheați au valoarea că nu depind de reguli scrise dinainte. Ponderile mai mari pentru reguli trebuie citite în acest context.
- Validarea are doar 100 de fraude. Media celor mai bune 20 de ponderi reduce supra-ajustarea, dar nu o elimină.
- Testul a fost deja folosit o dată de autorul inițial pentru evaluarea oficială, așa că acesta e al doilea raport pe același test.
- Toate datele sunt sintetice.
