# DUKE · 雅努斯和城郊地图数据接入说明

[下载整份资料（ZIP）](https://github.com/dotty77/dukezzz-pages-test/archive/refs/heads/map-guide.zip) · [坐标矩阵](projection.json) · [离线示例](demo.mjs) · [运行结果](sample-output.json)

压缩包内含说明、坐标矩阵和示例。若需要完整复算，文末提供了按需获取 15 个公开文件的方法。

适合本地只读导航。以下依据 [DUKE 公开仓库 6d2c513 的 docs 目录](https://github.com/dotty77/dukezzz-pages-test/tree/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs)。雅努斯用 `janus`，城郊用 `suburbs`。若只想省掉重复标点，先用[图标与路线端点对照表](https://github.com/dotty77/dukezzz-pages-test/blob/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/research/source-route-endpoints.json)，再查[原始物件表](https://github.com/dotty77/dukezzz-pages-test/blob/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/gameplay-points-compact.json)。

## 1　网页点位有没有世界 XYZ？

部分有。以雅努斯北面的电子保险箱 `J-E01` 为例。

1. [雅努斯标点](https://github.com/dotty77/dukezzz-pages-test/blob/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/janus-data.json)的 `points[]` 中，`J-E01.worldPosition` 为空，原记录只有图上位置。城郊用[另一份表](https://github.com/dotty77/dukezzz-pages-test/blob/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/suburbs-data.json)。
2. 在端点表的 `maps[]` 中按 `map` 取图，在 `points[]` 中按 `sourcePointId` 找 `J-E01`。它有一个中等置信度候选 `171300330:201`。原始 Unity XYZ 为 `(-8.438555, 5.5104628, -195.89096)`。该点投影距图标中心约 6.45 像素。配置坐标可查，图标对应关系仍有误差。
3. 用候选 `id` 在原始物件表同图的 `objects[]` 核对 `worldPosition` 和刷新条件。出生点另查 `configuredHighRiskEntryCandidates`，撤离参考见[出生和撤离位置](https://github.com/dotty77/dukezzz-pages-test/blob/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/research/spawn-exit-locations.json)。配置候选不能证明当前对局已启用。

| 对照表收录范围 | 单一对应 matched | 多候选 ambiguous | 未映射 unmapped |
| --- | ---: | ---: | ---: |
| 雅努斯 138 个 | 91 | 31 | 16 |
| 城郊 112 个 | 87 | 8 | 17 |

统计限这份端点表。实际接入时检查 `confidence` 和 `projectionErrorPixels`。多候选给用户选择，未映射保留图标。不要为缺失高度的点直接补 Y=0。

## 2　世界坐标怎样转到网页资料图？

水平面用 Unity 的 X、Z，高度 Y 单独保存。左上为原点，向右和向下为正。附件的 `projection.json` 把两张图统一为 2×3 的归一化矩阵，来源为[雅努斯配准](https://github.com/dotty77/dukezzz-pages-test/blob/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/research/janus-source-registration.json)和[城郊配准](https://github.com/dotty77/dukezzz-pages-test/blob/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/research/suburbs-source-registration.json)。直接读取原配置时，雅努斯的 `matrixRows` 输出像素，城郊的 `normalizedRowVectorMatrix` 是 3×2 行向量格式。可直接复用[网站正反变换](https://github.com/dotty77/dukezzz-pages-test/blob/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/source-route-projection.js#L37-L53)。

```python
import json
from pathlib import Path

maps = json.loads(Path("projection.json").read_text(encoding="utf-8"))["maps"]

def to_pixel(name, X, Y, Z):
    cfg = maps[name]
    (a, b, c), (d, e, f) = cfg["normalizedMatrixRows"]
    width, height = cfg["size"]
    u, v = a*X + b*Z + c, d*X + e*Z + f
    return u*width, v*height, Y

print(to_pixel("janus", -8.438555, 5.5104628, -195.89096))
# 约 (907.6591, 91.3512, 5.5104628)
```

反算仅恢复 X、Z。网页的[游戏坐标视图](https://github.com/dotty77/dukezzz-pages-test/blob/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/native-map2d.js#L113-L114)另有缩放、旋转和平移。若读 [3D 点位表](https://github.com/dotty77/dukezzz-pages-test/blob/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/assets/maps3d/janus/points.json)，Three.js 的 `position` 使用 `[-X,Y,Z]`，经配准的估计点可带 `approximate:true`。原始 Unity `worldPosition` 不用再翻转。

**游戏小地图仍需单独标定。** 这些矩阵只处理世界坐标与网页资料图之间的关系。建议在同一楼层找至少三个分散且不共线的地标，另留地标测误差。若小地图随镜头旋转或改变缩放，先统一朝向和比例。只匹配到一个图标时，高度仍然未知。

## 3　底图有裁切拼接或独立楼层吗？

网站按整张图绘制，[雅努斯](https://github.com/dotty77/dukezzz-pages-test/blob/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/assets/source-7.png)为 1500×1512，[城郊](https://github.com/dotty77/dukezzz-pages-test/blob/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/assets/source-8.png)为 1675×1323。部分原始标注图分别为 1616×1629 和 1800×1422。已有归一化坐标时，乘实际底图宽高。两图各用一套全图变换，独立验证的均方根误差约为 7.82 和 13.55 像素，局部可能更大。

此版公开资料未见这两张图完整的逐层原始底图。网站无需按地区分别重排，原作者制图时是否裁过图无法从成品判断。NavMesh 的 tile 分块属于导航数据。

## 4　如何判断楼层？

先查 `floors`、`floorEvidence` 和 `region`。无标注时保留未知。雅努斯 `J-E27` 有两个候选高度，约 17.88 与 28.66，两者在平面上容易混淆。可结合上一帧所在导航面、最近的楼梯或电梯出口和本次行走连通性缩小范围。仍有歧义时让用户选层。不同楼栋的 1F 可能高度不同。

[网页楼层筛选](https://github.com/dotty77/dukezzz-pages-test/blob/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/app.js#L189-L191) · [多候选显示](https://github.com/dotty77/dukezzz-pages-test/blob/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/source-map-route.js#L62-L68) · [雅努斯搜索区域](https://github.com/dotty77/dukezzz-pages-test/blob/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/research/janus-search-regions.json)

## 5　如何计算步行路线和特殊连接？

- 2D 路线用原始 Unity 坐标网格，[雅努斯 5963 个多边形](https://github.com/dotty77/dukezzz-pages-test/blob/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/extraction/navmesh-research/janus-navmesh.json)和[城郊 5824 个多边形](https://github.com/dotty77/dukezzz-pages-test/blob/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/extraction/navmesh-research/suburbs-navmesh.json)。不要将 Three.js 漫游专用的 `navigation.json` 直接传给这套解析器。
- [网格解析](https://github.com/dotty77/dukezzz-pages-test/blob/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/nav-route.js#L77-L118)按 `tiles[].polygons[].vertices` 取本块顶点。邻接值 0 表示无连接，普通邻接值减 1 得到同块索引。高位含 `0x8000` 时要核对相邻块反向出口、共享边及高度。细节三角面用于贴地。
- [步行寻路](https://github.com/dotty77/dukezzz-pages-test/blob/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/nav-route.js#L163-L179)先吸附端点，默认最大距离为 2 个世界单位，再用 A* 走多边形通道。返回 `complete`、`off_mesh`、`unreachable` 等状态。步行无解时不要直线跨墙、跨层补路。
- [路由组装](https://github.com/dotty77/dukezzz-pages-test/blob/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/route-ui.js#L52-L71)会读取[场景有向连接](https://github.com/dotty77/dukezzz-pages-test/blob/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/research/native-route-links.json)，雅努斯另有[光映中心电梯和门禁](https://github.com/dotty77/dukezzz-pages-test/blob/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/research/lumina-elevator-links.json)。城郊的[裂隙](https://github.com/dotty77/dukezzz-pages-test/blob/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/research/suburbs-transit-links.json)由[交通路由](https://github.com/dotty77/dukezzz-pages-test/blob/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/transit-route.js#L110-L118)按显式启用的 ID 加入。只认记录中的起点到终点。3D 漫游还包含[额外电梯与升降台](https://github.com/dotty77/dukezzz-pages-test/blob/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/map-3d-outdoor.js)，需单独校验。
- 实测公开代码，光映中心下层到一层只步行时不可达，计入电梯后为 `conditional`。城郊野人镇到绮梦沙滩的裂隙默认未启用，打开对应有向连接后为 `conditional`。这仅代表有条件路线，无法保证本局门禁、任务、动态障碍或电梯开放情况。显示时分开画 `walking` 和 `special` 段，保留提示。

## 6　哪些保险箱会刷？怎样判断互斥？

资料图的 `fixed_source` 只说明原图没有标为随机。配置表可读 `groupId`、`configId`、`refreshCondition.classification`、`refreshCondition.conditionalExpression` 和 `highRiskDefaultSuitePresence`。在当前示例参考规则 `difficultyId=213` 下，同一组启用某一套配置时，电子箱能否同时出现要看所有候选的 `memberSuites` 是否有共同编号。

| 地图 / groupId | 201 | 202 | 203 | 判定 |
| --- | --- | --- | --- | --- |
| 雅努斯 171300330 | [1] | [2] | [3] | 这三个配置互斥 |
| 城郊 171200226 | [4,5] | [4,6] | [5,6] | 任意两个有交集，三个没有共同交集 |

同一位置可能对应多个配置，先把它们当成备选，再逐组判断。不同组的编号不能直接比较。缺配置时应保留未知。网站[沿途电子箱检查](https://github.com/dotty77/dukezzz-pages-test/blob/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/along-route-targets.js#L1-L35)提供了具体实现。即使组内固定，也取决于该组是否启用。无法据此给出整局刷新率、实际掉落率或必刷承诺。

## 运行附件示例

只验证坐标可直接用上面的 Python 示例。验证实际网站代码可使用 Node.js 24，无需安装包。若已有对应版本的公开仓库，在附件目录执行以下命令。

```sh
node demo.mjs "你的仓库路径/docs"
```

没有仓库时，可选用以下两条命令。第一条仅从 GitHub 下载固定版本的 15 个公开文件，约 6.6 MB，校验 SHA-256，保留同名已有文件。第二条离线复算。对照结果见 `sample-output.json`。脚本不连接游戏，不访问账号。

```sh
node fetch-public.mjs
node demo.mjs
```

来源建议标注为 DUKE 绝区零工具站，底图与原标点按 [来源说明](https://github.com/dotty77/dukezzz-pages-test/blob/6d2c5136fbfaa91465996e9f4dcdf711b581a446/docs/source-notes.md#L11-L20)保留 KELZERO 等原作者署名。本文只说明公开技术资料，第三方素材和游戏内容的权利仍归原权利人。
