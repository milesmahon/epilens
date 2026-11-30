# epilens
Visualize stereo-EEG electrodes on a 3D model brain.

https://github.com/user-attachments/assets/ec1042a7-53a1-4010-98a1-6cf3374ade28

## How to run

Download via the [installer](https://github.com/milesmahon/epilens/releases/latest) or:

```
$ git clone <this repo>
$ cd <this repo>
$ uv sync
$ uv run epilens
```

Place electrodes by typing them, e.g.:

```
> STG RHH # entry, target
> RPUL # defaults to lateral entry
> orbitofrontal, lhh # infers LOF
```

Supports tabs/multiple plans and allows manual movement of the electrodes

Coordinates are in generic MNI space

### More electrode entry examples:
| You type | You get |
|---|---|
| `STG RHH` | entry R superior temporal gyrus, target R hippocampal head |
| `OFC LHB` | entry L orbitofrontal cortex, target L hippocampal body |
| `RPUL` | target R pulvinar, straight lateral entry (the default when no entry is given) |
| `from left MTG to the left head of hippocampus, 10 contacts` | same idea, written out |
| `target -25 -20 -15 entry lateral` | exact MNI coordinates |

### CSV/Excel
Supports import and export to/from csv/excel: one row per contact, with contact labels like `LAH1` and MNI coordinates (columns
such as `MNI X`, or `MNI X,Y,Z_1` to `_3`). Grids and strips are skipped.

### Patient brain
Epilens can show a patient's own brain. Drop the patient's CAT12/26 output folder onto the page. It needs:

| File | Description |
|---|---|
| `MR.nii` | the patient's T1 MRI in AC-PC space |
| `y_MR.nii` | CAT12's deformation from its template to native space |
| `p1MR.nii`, `p2MR.nii` | CAT12's gray and white matter maps |
| `Surfaces.mat` | the patient's cortical surface (vertices and faces) |

Used if present: `p3MR.nii` (CSF), `neuromorphometrics_MR.nii` and `aal3_MR.nii` (CAT12's atlases of the patient, see below), `ACPCmm.mat` (AC and PC markers) and `CT.nii` (CT sections). Ignores other files.

**Privacy** The app runs only on your computer and makes no network calls. Imaging is stored in memory (not saved to disk). 
Plan names and coordinates are saved to disk. Don't put sensitive info in plan names.

**Adding words:** abbreviations and phrasings are in `src/epilens/data/aliases.csv`
(`alias,base,modifier`).

## Further notes on imaging

### Where everything comes from
epilens uses the same MNI space as CAT12/26, **ICBM152 2009c (MNI152NLin2009cAsym)** and the atlases it uses.
This means the only conversion between spaces is from this MNI space to native space via the CAT26 files, if provided.

**Template brain:** the ICBM152 2009c average brain, labelled with the Neuromorphometrics atlas (plus AAL3 for the pulvinar and anterior thalamic nucleus).

**Patient brain:** the cortex is always the patient's own surface. For labels and deep structures, include CAT12's
atlas files for the patient, `neuromorphometrics_MR.nii` and `aal3_MR.nii`:
- **With them,** epilens shows CAT12's atlas fitted to this patient.
- **Without them,** epilens fits the template's atlas to the patient itself using `y_MR.nii`, and the deep structures are template shapes.

### MNI coordinates
Every MNI coordinate is in ICBM152 2009c. Other software using different MNI versions will differ by 1-5mm.

In the export, the contact MNI coordinates are resolved backwards from native to MNI via `y_MR.nii`.

### Compared with CAT12's output
epilens uses CAT12's files as they are, except:
- **Everything is put on a 1 mm grid** (labels, brain outline, 2D sections). Region edges can move by up to 0.5 mm, and the 2D sections are slightly softer than the scan.
- **Deep structures are smoothed** for display.
- **Without CAT's atlas files,** epilens fits the atlas itself with `y_MR.nii`, adding < 0.2 mm


## 

```bash
uv sync
uv run pytest                           # browser tests use the system google-chrome
uv run epilens                          # http://localhost:8737/
uv run python scripts/build_atlas.py    # rebuild src/epilens/data (downloads atlases)
```

## Disclaimer
epilens is a research tool not approved for medical use. All anatomy and coordinates are approximate.
