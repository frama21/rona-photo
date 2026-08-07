# Auto-Enhance CNN — Evaluation Report

Generated 2026-08-07T01:13:43+00:00 · checkpoint `/root/runs/r2_big/best.pt` (epoch 49) · 489 validation images · 1,227,562 trainable parameters

> **On metric selection.** This model performs _multi-output regression_ - it predicts 10 continuous slider values. Accuracy, precision, recall, F1, confusion matrices and ROC/AUC are classification metrics with no native meaning for continuous output. They appear below only over an explicitly defined binarisation (direction-of-change with a dead-band, and the yes/no questions in the ROC section), and are labelled as derived wherever they occur. The metrics that genuinely characterise this model are **PSNR / SSIM / Delta-E** on the rendered image and **MAE / MSE / R²** on the parameters.

> **What "reference" means.** MIT-Adobe FiveK provides the expert's _image_, never their slider values, so there is no ground-truth parameter vector. The reference here is recovered per image by optimising parameters through the same differentiable renderer until the render best matches Expert C. It is therefore the **ceiling this transform can reach**, and parameter metrics measure the model against that ceiling rather than against an unattainable ideal.

## 1. Image-space metrics (primary)

`input` is the unedited photo, i.e. what you get by doing nothing. The model has to beat that. `reference ceiling` is the best this renderer can do.

| metric    | input (no edit) | model        | reference ceiling |
| --------- | --------------- | ------------ | ----------------- |
| PSNR (dB) | 19.30           | **23.60**    | 29.86             |
| SSIM      | 0.8001          | **0.8765**   | 0.9212            |
| Delta-E76 | 14.158          | **9.263**    | —                 |
| MAE       | 0.10431         | **0.05893**  | —                 |
| MSE       | 0.020827        | **0.006787** | —                 |

## 2. Regression metrics per parameter

| parameter  | MAE    | MSE       | RMSE   | R²    | bias    | ref σ  |
| ---------- | ------ | --------- | ------ | ----- | ------- | ------ |
| exposure   | 0.4404 | 0.3265    | 0.5714 | 0.578 | -0.0745 | 0.8795 |
| contrast   | 16.48  | 492.7     | 22.2   | 0.255 | -1.571  | 25.71  |
| highlights | 43.62  | 2765      | 52.58  | 0.123 | +1.388  | 56.14  |
| shadows    | 11.91  | 308.4     | 17.56  | 0.281 | +2.016  | 20.71  |
| whites     | 25.24  | 1372      | 37.03  | 0.149 | -2.24   | 40.15  |
| blacks     | 53.2   | 3650      | 60.41  | 0.056 | -7.643  | 62.18  |
| vibrance   | 39.48  | 2358      | 48.56  | 0.017 | -1.304  | 48.98  |
| saturation | 25.44  | 1087      | 32.97  | 0.126 | -0.5339 | 35.27  |
| temp       | 1284   | 5.544e+06 | 2354   | 0.045 | -387.9  | 2410   |
| tint       | 34.77  | 2060      | 45.38  | 0.515 | -2.489  | 65.16  |

`bias` is mean(pred − ref): positive means the model systematically over-applies that slider. `ref σ` is the spread of the reference; R² is only meaningful relative to it.

## 3. Derived classification report

Direction of change per parameter, three classes (**dec** / **keep** / **inc**) using a dead-band. Derived from the regression output — see the caveat above.

| parameter  | accuracy | precision (macro) | recall (macro) | F1 (macro) | F1 (weighted) |
| ---------- | -------- | ----------------- | -------------- | ---------- | ------------- |
| exposure   | 0.869    | 0.511             | 0.484          | 0.497      | 0.875         |
| contrast   | 0.507    | 0.476             | 0.466          | 0.469      | 0.512         |
| highlights | 0.499    | 0.437             | 0.426          | 0.404      | 0.542         |
| shadows    | 0.777    | 0.361             | 0.357          | 0.356      | 0.751         |
| whites     | 0.877    | 0.494             | 0.423          | 0.443      | 0.860         |
| blacks     | 0.419    | 0.401             | 0.350          | 0.327      | 0.439         |
| vibrance   | 0.429    | 0.435             | 0.390          | 0.341      | 0.423         |
| saturation | 0.591    | 0.428             | 0.426          | 0.392      | 0.546         |
| temp       | 0.526    | 0.476             | 0.466          | 0.466      | 0.513         |
| tint       | 0.706    | 0.582             | 0.575          | 0.576      | 0.703         |

## 4. ROC / AUC on derived binary decisions

| decision          | AUC   |
| ----------------- | ----- |
| needs brightening | 0.902 |
| needs warming     | 0.690 |
| needs shadow lift | 0.598 |
| needs more punch  | 0.749 |

## 5. Learning curves

![learning_curves](figures/learning_curves.png)

## 6. Metric distributions

![metric_distributions](figures/metric_distributions.png)

## 7. Predicted vs reference

![pred_vs_reference](figures/pred_vs_reference.png)

## 8. Residual plots

![residuals](figures/residuals.png)

## 9. Direction confusion matrices (derived)

![confusion_matrices](figures/confusion_matrices.png)

## 10. ROC curves (derived)

![roc](figures/roc.png)

## 11. Qualitative samples

![samples](figures/samples.png)

## 12. Training log

| epoch | train L1 | val L1  | sec |
| ----- | -------- | ------- | --- |
| 1     | 0.08202  | 0.09077 | 38  |
| 2     | 0.06522  | 0.08359 | 23  |
| 3     | 0.05999  | 0.07299 | 24  |
| 4     | 0.05741  | 0.07405 | 23  |
| 5     | 0.05395  | 0.07143 | 24  |
| 6     | 0.05255  | 0.06317 | 26  |
| 7     | 0.04877  | 0.06287 | 24  |
| 8     | 0.04717  | 0.06201 | 24  |
| 9     | 0.04657  | 0.06166 | 23  |
| 10    | 0.04436  | 0.06231 | 23  |
| 11    | 0.04317  | 0.06680 | 23  |
| 12    | 0.04249  | 0.06077 | 23  |
| 13    | 0.04208  | 0.06185 | 23  |
| 14    | 0.04089  | 0.06086 | 23  |
| 15    | 0.04018  | 0.06144 | 23  |
| 16    | 0.04093  | 0.06085 | 22  |
| 17    | 0.04077  | 0.06016 | 23  |
| 18    | 0.04044  | 0.06205 | 23  |
| 19    | 0.03883  | 0.06239 | 23  |
| 20    | 0.03800  | 0.06046 | 24  |
| 21    | 0.03797  | 0.05987 | 25  |
| 22    | 0.03785  | 0.06270 | 23  |
| 23    | 0.03759  | 0.06025 | 23  |
| 24    | 0.03832  | 0.06566 | 22  |
| 25    | 0.03861  | 0.06030 | 22  |
| 26    | 0.03715  | 0.06052 | 25  |
| 27    | 0.03664  | 0.06021 | 21  |
| 28    | 0.03630  | 0.06249 | 22  |
| 29    | 0.03617  | 0.06628 | 23  |
| 30    | 0.03655  | 0.06277 | 22  |
| 31    | 0.03518  | 0.06120 | 22  |
| 32    | 0.03603  | 0.06065 | 23  |
| 33    | 0.03574  | 0.06019 | 23  |
| 34    | 0.03614  | 0.06290 | 23  |
| 35    | 0.03658  | 0.05983 | 24  |
| 36    | 0.03530  | 0.06100 | 23  |
| 37    | 0.03514  | 0.05974 | 23  |
| 38    | 0.03446  | 0.05956 | 23  |
| 39    | 0.03437  | 0.06095 | 22  |
| 40    | 0.03457  | 0.06272 | 22  |
| 41    | 0.03433  | 0.06163 | 20  |
| 42    | 0.03514  | 0.05993 | 22  |
| 43    | 0.03442  | 0.06044 | 22  |
| 44    | 0.03437  | 0.05945 | 22  |
| 45    | 0.03373  | 0.06065 | 23  |
| 46    | 0.03347  | 0.06031 | 23  |
| 47    | 0.03404  | 0.06030 | 23  |
| 48    | 0.03323  | 0.05948 | 22  |
| 49    | 0.03412  | 0.05901 | 22  |
| 50    | 0.03302  | 0.05935 | 22  |
| 51    | 0.03347  | 0.05972 | 22  |
| 52    | 0.03244  | 0.06058 | 21  |
| 53    | 0.03245  | 0.05996 | 21  |
| 54    | 0.03340  | 0.05964 | 20  |
| 55    | 0.03271  | 0.05996 | 22  |
| 56    | 0.03298  | 0.06128 | 21  |
| 57    | 0.03272  | 0.05989 | 21  |
| 58    | 0.03277  | 0.06131 | 22  |
| 59    | 0.03216  | 0.05989 | 21  |
| 60    | 0.03198  | 0.06019 | 22  |
| 61    | 0.03217  | 0.05947 | 22  |
| 62    | 0.03211  | 0.05998 | 22  |
| 63    | 0.03197  | 0.06050 | 23  |
| 64    | 0.03274  | 0.06069 | 21  |
| 65    | 0.03256  | 0.05943 | 23  |
| 66    | 0.03226  | 0.05982 | 24  |
| 67    | 0.03207  | 0.05966 | 23  |
| 68    | 0.03147  | 0.06040 | 23  |
| 69    | 0.03192  | 0.06038 | 23  |
| 70    | 0.03150  | 0.05999 | 22  |
| 71    | 0.03188  | 0.05976 | 23  |
| 72    | 0.03206  | 0.05941 | 23  |
| 73    | 0.03127  | 0.05951 | 23  |
| 74    | 0.03136  | 0.06002 | 23  |
| 75    | 0.03145  | 0.05966 | 24  |
| 76    | 0.03198  | 0.05999 | 23  |
| 77    | 0.03187  | 0.06024 | 23  |
| 78    | 0.03099  | 0.06008 | 23  |
| 79    | 0.03129  | 0.05969 | 23  |
| 80    | 0.03134  | 0.05974 | 24  |
| 81    | 0.03106  | 0.06003 | 24  |
| 82    | 0.03104  | 0.06009 | 24  |
| 83    | 0.03111  | 0.06019 | 25  |
| 84    | 0.03104  | 0.06021 | 25  |
| 85    | 0.03103  | 0.05995 | 24  |
| 86    | 0.03091  | 0.05997 | 24  |
| 87    | 0.03088  | 0.06003 | 24  |
| 88    | 0.03099  | 0.06007 | 24  |
| 89    | 0.03102  | 0.05989 | 24  |
| 90    | 0.03086  | 0.06001 | 22  |
| 91    | 0.03072  | 0.06001 | 24  |
| 92    | 0.03121  | 0.06000 | 24  |
| 93    | 0.03055  | 0.06006 | 23  |
| 94    | 0.03065  | 0.06002 | 23  |
| 95    | 0.03094  | 0.05996 | 22  |
| 96    | 0.03078  | 0.05992 | 23  |
| 97    | 0.03057  | 0.05993 | 23  |
| 98    | 0.03089  | 0.05997 | 23  |
| 99    | 0.03107  | 0.05996 | 24  |
| 100   | 0.03078  | 0.05997 | 21  |
