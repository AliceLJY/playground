# playground

做着玩的小东西，一个仓一个子目录，共用一个 Pages 站点。首页分三排：上手玩的小游戏、转着看的 3D 展页，和放着看的 AI 幕后。

**在线：https://aliceljy.github.io/playground/**

## 小游戏

| 玩意 | 是什么 | 技术 |
|---|---|---|
| [花城收租佬](guangzhou-rich/) · [玩](https://aliceljy.github.io/playground/guangzhou-rich/) | 一圈广州街区的收租桌游：挑掷一颗还是两颗，买地、交租、回自己的地加盖，十五轮后比身家；对手是规则机器人，也可以填你自己的 key 换成 DeepSeek / 千问，在合法选项里替对手做决定、顺带说句嘴炮 | 纯 HTML/CSS/JS，规则全在带种子的代码里，模型只在合法选项里选；key 从你的浏览器直连服务商 |
| [穆柯寨 · 不打不相识](muke-zhai/) · [玩](https://aliceljy.github.io/playground/muke-zhai/) | 京剧《穆柯寨》的一段做成横版动作小游戏：穆桂英先打掉孟良的金盔，再和杨宗保对枪，架开与对枪攒「心动」，攒满两人并肩亮相；三个角色的扮相照京剧剧照出原画，18 段动作由图生视频切帧 | Canvas 2D 逐帧图集，逻辑可无头跑，零依赖 |
| [煤球打工记](coal-shift/) · [玩](https://aliceljy.github.io/playground/coal-shift/) | 像素办公室里左右挪小煤球接咖啡、躲红色 bug，撑满 60 秒准点下班；只说了一句话，游戏由 Codex 自己写、自己试玩 | 二维画布，代码画的像素画，Web Audio 合成音效，键盘与触屏，单文件离线可玩 |
| [煤球突围](coal-breakout/) · [玩](https://aliceljy.github.io/playground/coal-breakout/) | 小黑煤球带着人工智能小助手闯三关：幻觉宝石会咬人、文字墙挤压空间、额度重置强制停火。单指拖动，自动开火，升级选工作流卡，击败首领后保存结算图 | 二维像素图集由代码生成，实时合成芯片音乐，固定步长确定性模拟，零运行时依赖，无外部素材 |
| [搭台 · 茶楼早市](datai-teahouse/) · [玩](https://aliceljy.github.io/playground/datai-teahouse/) | 广州茶楼早市，伙计把你安排到还有空位的桌，和陌生人搭台。没有聊天框，只能落座、斟茶、叩指、揭盖、翻报纸、夹一件、唔该、离席；坐下拣茶、头泡洗杯，喊伙计拿点心纸从十四样五档里下单，点心车每半分钟到桌边一趟全桌抢；五分钟一市，收市离席埋单可存图。桌上的别人是最近来过的人和你自己前几次来访的回放（只留动作时间线，不留名字和文字），人少时补两个标明「不是真人」的灰色身影 | 二维画布，分桌规则与来访回放在 Node 可测的核心里，合成音效，痕迹存在一个 Cloudflare Worker 里七天过期，手机竖屏 |
| [候场厅 · 开演前五分钟](show-foyer/) · [玩](https://aliceljy.github.io/playground/show-foyer/) | 一出戏开演前的线上候场厅，五分钟一场：一座戏台、十二个座，和陌生人一起等开演。没有聊天框，只能落座、点灯、鼓掌、给邻座递茶、拍舞台、翻节目单、离席；厅满自动开下一厅，整点一声锣，幕后有鼓点在热身，三遍铃、场灯渐暗、幕布拉开就开演。厅里的别人是浏览器记着的你自己前几次来访的回放，人少时补三个标明「非真人」的灰色身影；散场领一张「今晚谁来过」合影图。戏名与演出单位是真实巡演剧目的公开信息，以后有新戏会换 | 二维画布；分厅、来访回放、三遍铃与幕后日程在 Node 可测的核心里；合成音效；无服务器无请求；手机竖屏 |
| [你是哪一根柱](yueju-pillars/) · [玩](https://aliceljy.github.io/playground/yueju-pillars/) | 粤剧剧团靠六位主演撑起整台戏，叫六柱制。答八道日常小题，看你是哪一柱，读几条有出处的粤剧知识、看你在《帝女花》里演谁，长按保存分享图 | 普通 HTML 加画布分享图；题目、事实与计分在 Node 可测的核心里，测试穷举 4^8 种答法检查结果分布；手机竖屏 |
| [细雨剑门](jianmen-drizzle/) · [玩](https://aliceljy.github.io/playground/jianmen-drizzle/) | 走进高剑父 1926 年的《山水》（写陆游「细雨骑驴入剑门」诗意），细雨和流云里转头找诗里写的四处，每看准一处诗笺写出一句；转过身，是画家没画的那一半 | PINOC（Viggle JST-2）一张画生成的高斯泼溅场景 + PlayCanvas，着色器里的流云与飞瀑，合成雨声，键鼠与触屏 |
| [辋川卧游 · 鹿柴](wangchuan/) · [玩](https://aliceljy.github.io/playground/wangchuan/) | 王维《鹿柴》，四句诗四幅照唐人勾线平涂画法的画，一幅一幅往山里走：远望空山，林边闻人语，斜阳照进深林，返照落在青苔上、树影慢慢挪；卷尾素纸上诗一行行显出来。留两秒也有两秒的收获 | AI 生图（带《女史箴图》唐摹本与欧阳询楷书作参考），每幅一张深度图加一个全屏着色器做推镜、云气、返照、树影与换景，Web Audio 合成风声，无构建无依赖 |
| [打回乐池](yingge-pit/) · [玩](https://aliceljy.github.io/playground/yingge-pit/) | 英歌小戏台上，白衣木偶从乐池往上爬，铁枝一亮就点那一道，英歌纸偶出槌把它打回去；三波、大锣「大英歌」，两个人可以同一台手机一起打 | 二维画布，短片素材拼的戏台与纸偶，代码画的木偶，合成锣鼓，触屏与键盘，竖屏横屏都行 |
| [药性配对](herb-match/) · [玩](https://aliceljy.github.io/playground/herb-match/) | 药材从药柜上落下，赶在落地前分进寒、凉、温、热四个药篓；分错了药签翻面讲为什么。只为认识四气，不是医疗建议 | 二维画布，代码画的扁平药材，合成音效，触屏与鼠标，竖屏横屏都行 |
| [药研悬案局](https://github.com/AliceLJY/drug-mystery-desk) · [玩](https://aliceljy.github.io/drug-mystery-desk/) | 七宗临床试验悬案：读证物、连线索、击破证词，证据链完整才能结案。案件纯属虚构。独立仓作品，这里只放入口 | React 单文件版，进度存浏览器本地，手机电脑都行 |
| [骑楼雨夜](qilou-rain/) · [玩](https://aliceljy.github.io/playground/qilou-rain/) | 雨夜的西关骑楼街，三个沙井盖被顶开，巨型蟑螂涌上来：第一人称，远的用杀虫喷雾，贴脸用凉拖，逐个盖回井盖后赶末班渡轮；爬的、飞的、带壳的三种蟑螂各有预警 | Three.js 纯代码第一人称，没有图片、模型和音频，霓虹倒影与雨，键鼠与触屏，单文件离线可玩 |
| [巨虫围城 · 雨夜](rain-spider/) · [玩](https://aliceljy.github.io/playground/rain-spider/) | 雨夜的骑楼廊下走不完：同一段路一遍遍走，哪里不对就回头，没有就往前，连对六段到街口；再用拖鞋把雾里爬来的巨型白额高脚蛛砸回去，第二幕它吊着蛛丝荡下来，要算提前量；第三幕它躲在天台晾的衫后面，衫上透出的影子个个像长了腿，要盯出哪件后面的腿自己动了一下；扔中了它满天台乱窜，冒头就得手快拍下去 | 二维画布，画面全由 Gemini 出图（五处异常是局部改图后只剪下改动的那块），雨雾灯光、十处异常和声音是代码，触屏与键鼠 |
| [骑楼擂台](qilou-brawl/) · [玩](https://aliceljy.github.io/playground/qilou-brawl/) | 黄昏的西关骑楼街，粤剧武生从街口一路打上醒狮擂台：早茶阿婆、包租公、醒狮头，拳脚连段、翻滚格挡、锣鼓二阶段 | PINOC 一张图生成的高斯泼溅角色 + PlayCanvas，程序化街景与合成锣鼓，键鼠与触屏 |
| [深夜杂货店](diorama-walk/) · [玩](https://aliceljy.github.io/playground/diorama-walk/) | 雨夜街角的一块微缩模型，放大就走进那家还亮着灯的老杂货店值夜班；有惊吓，照着《夜班须知》撑到出店 | Three.js 方块灰盒，程序合成的方位音效，键鼠与触屏，单文件离线可玩 |
| [灯影守夜](shadow-gong/) · [玩](https://aliceljy.github.io/playground/shadow-gong/) | 散场后的皮影戏幕上举锣守灯：看兵器透光一亮就格挡，卡准了锣声一响、时间慢半拍，攒满架势再处决 | Three.js 2.5D，主角是 Google Flow 视频抠出的皮影精灵（?rig=1 换回代码版），程序化对手与合成音效，键鼠与触屏，单文件离线可玩 |
| [凉拖拍蟑螂](slipper-smash/) · [玩](https://aliceljy.github.io/playground/slipper-smash/) | 广州雨夜小巷里划屏拍蟑螂，别碰奶茶，最后拍服肌肉蟑螂 Boss | 二维画布，合成音效，触屏与鼠标，竖屏横屏都行 |
| [天台水枪大战](rooftop-splash/) · [玩](https://aliceljy.github.io/playground/rooftop-splash/) | 夏日天台的第一人称水枪对战，蓝橙电脑团队、三把水枪、水球与复活 | 三维程序化场景，键鼠与触屏，单文件离线可玩 |
| [小橘飞车 · 珠江杯](xiaoju-racing/) · [玩](https://aliceljy.github.io/playground/xiaoju-racing/) | 毛茸茸的小橘与五只猫同场竞速，漂移蓄气、氮气冲线 | Three.js，程序化毛发，单文件离线可玩 |
| [方块侏罗纪](dino-craft/) · [玩](https://aliceljy.github.io/playground/dino-craft/) | 第一人称方块生存沙盒：史前群岛走到哪生成到哪，挖方块、搭庇护所、简单合成；霸王龙追咬、草食恐龙成群逃跑、翼龙盘旋；无限子弹的转管机枪，夜里开头灯，活过第一夜 | Three.js 纯代码，代码生成的像素纹理图集，区块随走随生成与卸载，键鼠与触屏，单文件离线可玩 |
| [阿橘的广州骑游](aju-guangzhou-ride/) · [玩](https://aliceljy.github.io/playground/aju/) | 橘猫骑车穿过广州，三花挑战与风格街区探索 | Three.js，打包成单个离线 HTML |

## 3D 展页

| 玩意 | 是什么 | 技术 |
|---|---|---|
| [凸透镜成像 · 自己找规律](lens-lab/) · [看](https://aliceljy.github.io/playground/lens-lab/) | 一张光具座：平行光找焦点，再拖蜡烛、拖光屏把像对清楚，五种成像情况一种种找出来、表格自己填满，最后回答放大镜和投影仪为什么一个正一个倒 | Three.js，薄透镜公式实时计算，鼠标与触屏，单文件离线可看 |
| [Mac mini 换硬盘](mac-mini-teardown/) · [看](https://aliceljy.github.io/playground/mac-mini-teardown/) | Mac mini 硬盘满了，我不敢拆，就在 3D 里按 iFixit 换 SSD 指南替我拆一遍：21 步、13 颗螺丝、4 种刀头，读数一路涨；顺带看到内存焊在 M4 旁边，最后拔出一块不是普通 M.2 的硬盘 | Three.js 纯代码搭的机器，一个拆解进度驱动零件、读数与测试，键鼠与触屏，单文件离线可看 |
| [最靓的仔](gz-roach/) · [看](https://aliceljy.github.io/playground/gz-roach/) | 放大 85 倍的广州小强在红阶砖上原地跑：拖速度条看它从六条腿两组轮流着地，到前足抬起、再到只用后腿跑（按 Full & Tu 1991 实测）；单看、X 光、拆开、张翅，最后立起来戴墨镜亮相 | Three.js 纯代码搭的虫，一个速度驱动腿、面板与测试，键鼠与触屏，单文件离线可看 |
| [机械沙虫](sandworm/) · [看](https://aliceljy.github.io/playground/sandworm/) | 一份虚构的工程设计档案：沙漠地下掘进的机械沙虫，六个机位、X 光看地下、拆开装甲看内部 | Three.js 程序化建模，键鼠与触屏，单文件离线可看 |
| [户型图 · 三维小样](floorplan/) · [看](https://aliceljy.github.io/playground/floorplan/) | 从一张公有领域户型图读出墙、门窗和房间，拉成能转的三维，配上 CAD 平面图、光追效果图和冬至日照 | Three.js 手机竖屏页，数据与效果图来自本地出片工程 |
| [走进户型图](floorplan-walk/) · [看](https://aliceljy.github.io/playground/floorplan-walk/) | 同一张户型图做成能摆家具的彩色平面图：从家具库拖进去，切到 3D 房子从图上长出来，转着看或者从入户门走进去；真实日照、夜景、剖切、整屋换木色 | SVG 平面图 + Three.js，60 种家具（图例与模型移植自 floorplan-3d，MIT），键鼠与触屏，单文件离线可看 |
| [十三行江岸](thirteen-hongs/) · [看](https://aliceljy.github.io/playground/thirteen-hongs/) | 约 1805 年前后的广州商馆区江岸：十三座商馆、旗杆、码头、二十九条船和六百多个各忙各的人，水面有倒影；可俯瞰、第一人称走进去或跟随茶艇、挑夫、轿子等九个对象，天色可切黄昏与入夜，每隔几分钟发生一遍「茶箱落艇」 | Three.js 纯代码大场景，没有模型、图片和音频，WebGL 与 WebGPU 两版，鼠标与触屏，单文件离线可看 |
| [石室圣心大教堂](sacred-heart-cathedral/) · [看](https://aliceljy.github.io/playground/sacred-heart-cathedral/) | 广州石室圣心大教堂整座用代码搭出来：正立面三座门、玫瑰窗和一对八角石尖塔，侧面的高窗、飞扶壁和小礼拜堂，后殿；内部有束柱、红砖肋拱和投在地面与柱子上的彩窗色光；十八个视点，可环绕、漫游、飞行，上午、正午、傍晚三档光 | Three.js 纯代码，没有模型和图片，鼠标与触屏，单文件离线可看；建筑事实的出处在 facts.md |
| [圣家堂](sagrada-familia/) · [看](https://aliceljy.github.io/playground/sagrada-familia/) | 巴塞罗那圣家堂整座用代码搭出来：十八座塔、三个立面、切角街区；内部有树形柱、带采光口的拱顶和一冷一暖的彩窗光；十七个视点，可环绕、漫游、飞行，早晨、正午、傍晚三档光 | Three.js 纯代码，没有模型和图片，鼠标与触屏，单文件离线可看 |
| [岭南园林一角](lingnan-garden/) · [看](https://aliceljy.github.io/playground/lingnan-garden/) | 按查证过的岭南园林特征让 AI 画一张图，再用代码搭成能走进去的院子：青砖墙麻石脚、长方荷池接八角池、八角亭与廊桥、英石壁山与跌水、满洲窗与蚝壳窗、灰塑屋脊、荔枝木棉；可回到原图机位并叠原图对照 | 一张图到 Three.js 纯代码场景，特征出处见 facts.md，起始图为 AI 生成，第一人称步行，鼠标与触屏，单文件离线可看 |
| [花城秋岸](huacheng-autumn/) · [看](https://aliceljy.github.io/playground/huacheng-autumn/) | 广州海珠珠江南岸的秋天：簕杜鹃挂满天桥，白色有轨电车从花下开过，赤岗塔下异木棉开花，同岸西端是广州塔，对岸是珠江新城；时间从白天拖到入夜 | Three.js 纯代码沙盘，没有模型和图片，鼠标与触屏，单文件离线可看 |
| [雪线小木屋](snowline-cabin/) · [看](https://aliceljy.github.io/playground/snowline-cabin/) | 雪夜山顶一间亮着灯的木屋：点暗着的山头替它点灯，七座点满有流星；时间从黄昏拖到日出；还能进屋待一会儿 | Three.js 纯代码场景，没有模型和图片，鼠标与触屏，单文件离线可看 |
| [潮汐之下 · 黑洞撕裂恒星](tidal-disruption/) · [看](https://aliceljy.github.io/playground/tidal-disruption/) | 一颗恒星靠近超大质量黑洞，108 秒里经历接近、潮汐拉长、撕裂、回落碰撞、成盘和余波；黑洞周围的光线真的被弯折，盘的背面被弯到黑洞上下，朝向镜头的一侧更亮；时间轴可拖，镜头可转，物理说明写明哪些是近似 | Three.js 加自写 GLSL，光线弯折与碎屑都在 GPU 上算，锁 30 帧并按负载自动降画质，鼠标与触屏，单文件离线可看 |
| [浮空之城](sky-citadel/) · [看](https://aliceljy.github.io/playground/sky-citadel/) | 云海上方的体素小城：倒锥形岩体、城墙街巷、金线青铜穹顶主殿、四座卫星岛与石桥索桥、散成水雾的瀑布；时间从黎明拨到深夜，入夜窗子亮灯；点飞艇可跟拍绕岛 | Three.js 纯代码，近 48 万体素只上传外露面，阴影只烘一次，锁 30 帧，鼠标与触屏，单文件离线可看 |
| [机械钟齿轮 · 一张图生成](clockwork/) · [看](https://aliceljy.github.io/playground/clockwork/) | 把一张机械钟图解交给 Gemini 4 Argon，它一次写出的 3D 页面：三级齿轮按图上标的齿比咬合转动 | Gemini 4 Argon 一次生成，Three.js，键鼠与触屏 |
| [齿轮返修](gear-repair/) · [看](https://aliceljy.github.io/playground/gear-repair/) | DeepSeek Harness 一次写出的齿轮页把渐开线方向写反了一个符号，两对齿轮帧帧穿模；作者只给症状和查法，它自己修好。一键切换原版与返修后，红点标出穿模处 | Three.js，两版齿形代码原样保留，穿模检测与页面共用一份代码，鼠标与触屏 |
| [山河卷](shanhe-scroll/) · [看](https://aliceljy.github.io/playground/shanhe/) | 可以走进去的历史长卷：宣纸时间轴点开史料卡片，再一步迈进 360° 全景现场 | Three.js 全景球，换一个数据文件就能换题材 |
| [南禅寺大殿 · 一步步搭起来](nanchan-temple/) · [看](https://aliceljy.github.io/playground/nanchan-temple/) | 国内现存最早的木构建筑（唐建中三年 782 年重建）。11 个按钮一层层搭：台基、立柱、斗栱、梁架、椽、瓦，再拆开、装回。尺寸取自实测，剖视窗看屋顶的重量怎么经斗栱传到柱子，可切白天、黑夜 | Anatomy skill（MIT）生成的等轴 SVG，单文件，键鼠与触屏 |
| [西关大屋 · 推开看](xiguan-house/) · [看](https://aliceljy.github.io/playground/xiguan-house/) | 广州西关大屋的门口到正厅。点一下：趟栊拉进墙里、大门推开贴墙，屋面前坡扣到后坡上再掀到后面，前墙和两面山墙倒下，满洲窗推开；再点一下沿同一条时间线合上。部件全程不互相穿插，由测试逐帧检查 | 自写 Canvas 2D 等距渲染，键鼠与触屏 |

## AI 幕后

| 玩意 | 是什么 | 技术 |
|---|---|---|
| [派活回放](dispatch-replay/) · [看](https://aliceljy.github.io/playground/dispatch-replay/) | 回放真实的 Claude Code 工作，两份可切换：总调度用 68 分钟把 15 篇文章的事实核查拆给 21 个子 agent，每个读进十几万 token，交回的报告只有几百字；做一支短片时派 8 个子 agent，另叫 8 次外部 AI Codex 画图，Codex 在记录里是个黑箱 | 二维画布，数据从本机会话记录抽取（只留标签、时间、token 数和字数），可暂停拖动，手机电脑都行 |
| [agent 引擎是什么](agent-engine/) · [看](https://aliceljy.github.io/playground/agent-engine/) | 六个镜头讲清 API、引擎、harness 三层：只有 API 会卡在哪、加上循环能做什么、循环之外的失败怎么接住；页面里的循环是真跑的教学小实现 | 讲解页，纯前端，手动翻页或自动播放，手机电脑都行 |
| [手写板书](handwritten-board/) · [看](https://aliceljy.github.io/playground/handwritten-board/) | 两页手写板书一笔一笔写出来，讲的是它自己怎么做出来的：龙藏行书逐字揭示，一只手跟着笔尖走，红笔圈重点；可暂停、倍速、翻页或长卷、换字体 | DOM 文字加 SVG，GSAP 时间线，字体子集打包在页面里，没有构建步骤 |
| [像素办公室](ai-office/) · [看](https://aliceljy.github.io/playground/ai-office/) | 十一位 AI 伙伴各坐一张工位，按状态敲键盘、蹦跳撒彩带、到老板桌前排队敲门；送信员把推送当纸条递来，公告板留底。线上是演示版，真实版在自己机器上跑一个零依赖的小服务读本机状态 | Canvas 2D 像素风，演示剧本一分钟循环，白天傍晚夜晚按北京时间换灯，没有构建步骤 |
| [刀马旦精灵](daomadan-sprite/) · [看](https://aliceljy.github.io/playground/daomadan-sprite/) | 一张粤剧刀马旦原画，AI 变出待机、走、出枪、跳、受击五个游戏动作：照戏服资料改对颜色，每个动作从同一张画出发演一段图生视频再切成帧，最后放到舞台上试玩。跑步没做成，页面里写了原因 | Canvas 2D 逐帧图集（agent-sprite-forge 打包），WebP，没有构建步骤 |

## 小工具

| 玩意 | 是什么 | 技术 |
|---|---|---|
| [手机键盘](phone-keyboard/) · [看](https://aliceljy.github.io/playground/phone-keyboard/) | 安卓手机展开当 iPad 的蓝牙键盘加触控板，OPPO Find N6 专属版 | 安卓 App，安装包 25 KB，iPad 免装 |
| [手机遥控 Mac](https://github.com/AliceLJY/phone-remote) | 手机网页当 Mac 的无线键盘和快捷键面板，用手机输入法语音打字，绕开远程桌面打不进中文的问题；一键开出 Claude Code、Codex 等工具。独立仓作品，这里只放入口 | Mac 上一个零依赖小服务，手机端是网页 |

## 加一个新玩意

开工前先读 [制作与验收约定](AGENTS.md)，在玩意自己的目录写一页规格。

1. 在仓库根目录建它自己的文件夹。
2. 在 `.github/workflows/pages.yml` 里加一段，把它的静态产物拷进 `_site/<名字>/`。
3. 在根目录 `index.html` 对应的板块（小游戏、3D 展页、AI 幕后或小工具）里加一张卡片。首页打开先是板块落地页，点进去才是某一块的卡片；落地页上的个数和预览会自己跟上。要新开一个板块，照现有的抄一段 `<section class="board" data-key="英文短名" data-blurb="一句话介绍">`，里面保持「`h2.shelf` 紧跟 `div.grid`」，落地页会自动多一块；`roadmap.html` 顶部的计数格是手写的，要跟着加一格。
   卡片带一行图墙短标签 `data-tag="……"`（八个字以内，说玩法不说技术），再放一张封面到 `covers/<目录名>.webp`（640×480，截作品开场或最好看的一幕，用 `cwebp -q 78 -resize 640 480` 压，一张几十 KB）。外链作品推不出目录名，在卡片上写 `data-cover="covers/<名字>.webp"`。没放封面也不会坏，格子里显示「还没有封面」。板块落地页顶上那排三张图由 `<section>` 的 `data-hero` 指定。
4. 看一眼根目录 `roadmap.html`（进度表）：「已经上架」会自己从首页读，「还在打磨」「接下来想做」两张表是手写的，新玩意原来在表里就挪走。像素办公室的游戏室和陈列室菜单在 `ai-office/index.html`，也补一条。

纯静态的只要一条 cp。需要构建的把构建命令写进同一个 workflow —— 参考 `aju-guangzhou-ride` 用 `build.py` 把源码内联成单文件的做法。

用 `tools/build.mjs` 打成单文件的三维页，构建时用 `tools/csp.mjs` 的 `withCsp()` 在 `<head>` 最前面加一条内容安全策略：页面只能用文件里自带的代码和数据，任何联网请求、外部图片、字体都会被浏览器拒绝，所以「页面不从外面加载任何东西」这句话浏览器替你证明。新页照抄现有 build.mjs 的那一行即可，加完在本地跑一遍 `tools/csp-check.cjs`（用法写在文件开头），确认没有一处被自己的策略拦住。

## 本地预览

每个文件夹都能单独跑，走 http 不能双击（ES module 会被 CORS 拦）：

```bash
cd shanhe-scroll && python3 -m http.server 8777
```

## 许可

保留所有权利：这里的代码、美术、布局、音乐和影片都归我，复制或放进别的 app、产品要先经我书面同意；点子随意借鉴，欢迎自己做一个。完整条款见 [`LICENSE`](LICENSE)。

玩意本身的源码归我。打包进来的 `three.js` 保留它自己的 MIT 许可，见各文件夹里的 `THIRD_PARTY_NOTICES` / `THREE-LICENSE`。展页用到的外部素材（户型图、模型）和参考来源也写在各自的 `THIRD_PARTY_NOTICES` 里。
