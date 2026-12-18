# External road-surface threshold check

**Question.** Can the published feature values reach the prototype's initial 4 g impact threshold? This tests one condition, without simulating a crash.

Source: [Nauman Aslam, roadsurface_dataset_pk](https://github.com/NaumanAslam/roadsurface_dataset_pk/tree/1f15bffd6c68add9977934d4c944a6431a6c4bf7). The accompanying presentation (slides 14, 16, 18 and 21) describes Android recording in cars in Pakistan and a smoothing step. The CSV has per-clip extrema and summary features. The original rows and presentation are not redistributed. No explicit repository licence was identified.

## Reproduction

From the project directory, use Node 20+ and curl. On Windows use curl.exe.

    curl -fL https://raw.githubusercontent.com/NaumanAslam/roadsurface_dataset_pk/1f15bffd6c68add9977934d4c944a6431a6c4bf7/data_set_clipped.csv -o road.csv
    node tools/road-bounds.js road.csv

The tool checks SHA-256 before parsing. For each RAX, RAY and RAZ axis use the larger absolute value of its published minimum and maximum. Assume these axes represent acceleration in metres per second squared and divide by 9.80665. The CSV header does not specify units, so the conversion is conditional. The largest of the three axis peaks is a lower bound on the peak vector magnitude. Their Euclidean norm is an upper bound because the peaks may occur at different instants.

| Threshold | Below | Indeterminate | Reaches |
| --- | ---: | ---: | ---: |
| 2 g | 6,833 | 0 | 7 |
| 3 g | 6,840 | 0 | 0 |
| 4 g | 6,840 | 0 | 0 |
| 5 g | 6,840 | 0 | 0 |

The largest upper bound is approximately 2.56 g. All 6,840 published rows were included. The prototype threshold was already 4 g before this check.

## Interpretation

These results describe the published extrema only. Filtering, clipping, device mounting and vehicle type can change peaks. There are no synchronised time series or crash outcomes in this table to evaluate the speed gate, post-impact stillness or missed crashes. A higher threshold can miss genuine impacts. No accuracy, false-alarm rate, clinical effectiveness or real-world validation follows from these counts. Indian two-wheeler trials and independently labelled records remain necessary.
