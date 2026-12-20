// 离线参考目录：只保存站点 / 酒店的名称与区域信息，不包含实时价格、评分或余房。
// 新增城市时请同步运行 npm run validate:data 检查字段和引用。

const CITIES = [
  {
    id: 'beijing',
    name: '北京',
    aliases: ['北京市'],
    areas: [
      {
        id: 'oldtown',
        name: '老城中心',
        description: '故宫、天安门、王府井一带',
        aliases: ['故宫', '故宫博物院', '紫禁城', '天安门', '天安门广场', '王府井', '南锣鼓巷', '什刹海', '景山公园', '景山', '北海公园', '前门大街', '前门', '天坛', '天坛公园', '雍和宫', '国子监']
      },
      {
        id: 'haidian',
        name: '海淀园林',
        description: '颐和园、圆明园一带',
        aliases: ['颐和园', '圆明园', '圆明园遗址公园', '香山', '香山公园', '国家植物园', '北京大学', '清华大学']
      },
      {
        id: 'chaoyang',
        name: '朝阳活力',
        description: '三里屯、奥林匹克公园一带',
        aliases: ['三里屯', '三里屯太古里', '798艺术区', '798', '奥林匹克公园', '鸟巢', '国家体育场', '水立方', '国家游泳中心', '朝阳公园']
      },
      {
        id: 'greatwall',
        name: '长城山野',
        description: '八达岭、明十三陵一带',
        aliases: ['八达岭长城', '八达岭', '慕田峪长城', '慕田峪', '明十三陵', '十三陵', '居庸关长城', '居庸关']
      }
    ],
    stations: [
      { id: 'bj-south', name: '北京南站', area: '丰台区', areaIds: ['oldtown'], note: '北京主要高铁枢纽之一，适合前往老城中心一带。' },
      { id: 'bj-station', name: '北京站', area: '东城区', areaIds: ['oldtown', 'chaoyang'], note: '位于东城区，靠近老城中心与朝阳方向。', highSpeed: false },
      { id: 'bj-west', name: '北京西站', area: '丰台区', areaIds: ['oldtown', 'haidian'], note: '位于丰台区，往老城西部与海淀方向较方便。' },
      { id: 'bj-chaoyang-station', name: '北京朝阳站', area: '朝阳区', areaIds: ['chaoyang'], note: '位于朝阳区，适合东北方向高铁到发。' },
      { id: 'bj-qinghe', name: '清河站', area: '海淀区', areaIds: ['haidian'], note: '位于海淀区，适合京张方向与海淀北部行程。' }
    ],
    hotels: [
      { id: 'bj-mandarin', name: '北京王府井文华东方酒店', area: '东城区王府井', areaIds: ['oldtown'], note: '位于王府井商圈，适合以老城步行为主的行程。' },
      { id: 'bj-qianmen-jianguo', name: '北京前门建国饭店', area: '西城区前门', areaIds: ['oldtown'], note: '靠近前门—天桥一带，去老城景点方便。' },
      { id: 'bj-xinqiao', name: '北京新侨饭店', area: '东城区崇文门', areaIds: ['oldtown'], note: '靠近崇文门与王府井，适合老城行程。' },
      { id: 'bj-aman', name: '北京颐和安缦', area: '海淀区颐和园', areaIds: ['haidian'], note: '毗邻颐和园，适合安排海淀园林的一天。' },
      { id: 'bj-north-star', name: '北京北辰洲际酒店', area: '朝阳区奥林匹克公园', areaIds: ['chaoyang'], note: '位于奥林匹克公园附近，适合朝阳区行程。' }
    ]
  },
  {
    id: 'shanghai',
    name: '上海',
    aliases: ['上海市', '魔都'],
    areas: [
      {
        id: 'bund',
        name: '外滩与人民广场',
        description: '外滩、南京路、豫园一带',
        aliases: ['外滩', '南京路', '南京路步行街', '人民广场', '豫园', '城隍庙', '上海博物馆', '新天地', '田子坊']
      },
      {
        id: 'lujiazui',
        name: '陆家嘴',
        description: '东方明珠、上海中心一带',
        aliases: ['东方明珠', '东方明珠广播电视塔', '陆家嘴', '上海中心', '上海中心大厦', '上海环球金融中心', '金茂大厦', '滨江大道']
      },
      {
        id: 'disney',
        name: '浦东度假区',
        description: '上海迪士尼度假区',
        aliases: ['上海迪士尼乐园', '上海迪士尼度假区', '迪士尼', '迪士尼小镇']
      },
      {
        id: 'hengfu',
        name: '衡复风貌区',
        description: '武康路、衡山路一带',
        aliases: ['武康路', '武康大楼', '衡山路', '上海图书馆', '徐家汇', '徐家汇书院']
      },
      {
        id: 'zhujiajiao',
        name: '青浦水乡',
        description: '朱家角古镇',
        aliases: ['朱家角', '朱家角古镇', '课植园']
      }
    ],
    stations: [
      { id: 'sh-hongqiao', name: '上海虹桥站', area: '闵行区', areaIds: ['bund', 'lujiazui', 'hengfu'], note: '上海主要高铁枢纽之一，适合作为抵离上海的首选站点。' },
      { id: 'sh-station', name: '上海站', area: '静安区', areaIds: ['bund', 'lujiazui'], note: '位于静安区，靠近市中心与外滩方向。', highSpeed: false },
      { id: 'sh-south', name: '上海南站', area: '徐汇区', areaIds: ['hengfu', 'bund'], note: '位于徐汇区，适合衡复风貌区与市中心南部行程。', highSpeed: false }
    ],
    hotels: [
      { id: 'sh-peace', name: '上海和平饭店', area: '黄浦区外滩', areaIds: ['bund'], note: '位于外滩，适合以人民广场与外滩为主的行程。' },
      { id: 'sh-park', name: '上海国际饭店', area: '黄浦区人民广场', areaIds: ['bund'], note: '位于人民广场附近，去南京路与外滩方便。' },
      { id: 'sh-pudong-shangri-la', name: '上海浦东香格里拉大酒店', area: '浦东新区陆家嘴', areaIds: ['lujiazui'], note: '位于陆家嘴，适合浦东天际线与滨江行程。' },
      { id: 'sh-disneyland-hotel', name: '上海迪士尼乐园酒店', area: '浦东新区上海迪士尼度假区', areaIds: ['disney'], note: '位于迪士尼度假区内，适合乐园行程。' },
      { id: 'sh-hengshan', name: '上海衡山宾馆', area: '徐汇区衡山路', areaIds: ['hengfu'], note: '位于衡山路一带，适合衡复风貌区漫步。' }
    ]
  },
  {
    id: 'hangzhou',
    name: '杭州',
    aliases: ['杭州市'],
    areas: [
      {
        id: 'westlake',
        name: '西湖湖滨',
        description: '西湖、断桥、湖滨一带',
        aliases: ['西湖', '西湖风景区', '西湖风景名胜区', '断桥', '断桥残雪', '苏堤', '苏堤春晓', '白堤', '雷峰塔', '柳浪闻莺', '湖滨', '湖滨步行街', '西湖游船']
      },
      {
        id: 'lingyin',
        name: '灵隐与龙井',
        description: '灵隐寺、飞来峰、九溪一带',
        aliases: ['灵隐寺', '灵隐', '飞来峰', '法喜寺', '龙井村', '九溪烟树', '九溪十八涧']
      },
      {
        id: 'xixi',
        name: '西溪湿地',
        description: '西溪国家湿地公园',
        aliases: ['西溪湿地', '西溪国家湿地公园', '西溪']
      },
      {
        id: 'canal',
        name: '运河街区',
        description: '拱宸桥、小河直街一带',
        aliases: ['拱宸桥', '小河直街', '桥西历史文化街区', '京杭大运河', '大运河']
      },
      {
        id: 'oldtown',
        name: '吴山老城',
        description: '河坊街、南宋御街一带',
        aliases: ['河坊街', '清河坊', '南宋御街', '吴山', '城隍阁', '胡雪岩故居']
      }
    ],
    stations: [
      { id: 'hz-east', name: '杭州东站', area: '上城区', areaIds: ['westlake', 'oldtown', 'canal'], note: '杭州主要高铁枢纽之一，适合作为抵离杭州的首选站点。' },
      { id: 'hz-west', name: '杭州西站', area: '余杭区', areaIds: ['xixi', 'lingyin'], note: '位于城西，适合西溪、灵隐方向及城西行程。' },
      { id: 'hz-station', name: '杭州站', area: '上城区', areaIds: ['westlake', 'oldtown'], note: '靠近湖滨与吴山老城，适合以西湖为核心的短途行程。', highSpeed: false }
    ],
    hotels: [
      { id: 'hz-xihu-state', name: '杭州西湖国宾馆', area: '西湖区杨公堤', areaIds: ['westlake'], note: '坐落在西湖西线，适合以西湖游赏为主的行程。' },
      { id: 'hz-four-seasons', name: '杭州西子湖四季酒店', area: '西湖区灵隐路', areaIds: ['westlake', 'lingyin'], note: '位于西湖西侧，适合西湖与灵隐方向行程。' },
      { id: 'hz-youhao', name: '杭州友好饭店', area: '上城区平海路', areaIds: ['westlake'], note: '靠近湖滨商圈，步行游西湖方便。' },
      { id: 'hz-xixi-sheraton', name: '杭州西溪喜来登度假大酒店', area: '西湖区西溪', areaIds: ['xixi'], note: '靠近西溪湿地，适合安排西溪的一天。' },
      { id: 'hz-canalside', name: '杭州运河祈利酒店', area: '拱墅区大兜路', areaIds: ['canal'], note: '位于大运河畔，适合运河街区慢游。' }
    ]
  },
  {
    id: 'chengdu',
    name: '成都',
    aliases: ['成都市', '蓉城'],
    areas: [
      {
        id: 'oldtown',
        name: '宽窄与锦里',
        description: '宽窄巷子、武侯祠、锦里一带',
        aliases: ['宽窄巷子', '宽窄', '人民公园', '天府广场', '锦里', '锦里古街', '武侯祠', '成都武侯祠', '杜甫草堂', '青羊宫', '文殊院']
      },
      {
        id: 'chunxi',
        name: '春熙路与太古里',
        description: '春熙路、太古里、九眼桥一带',
        aliases: ['春熙路', '太古里', '成都太古里', '大慈寺', '九眼桥', '合江亭']
      },
      {
        id: 'panda',
        name: '熊猫基地',
        description: '成都大熊猫繁育研究基地',
        aliases: ['成都大熊猫繁育研究基地', '大熊猫繁育研究基地', '熊猫基地']
      },
      {
        id: 'dujiangyan',
        name: '都江堰与青城山',
        description: '都江堰、青城山一带',
        aliases: ['都江堰', '都江堰景区', '青城山', '青城前山', '青城后山', '南桥']
      }
    ],
    stations: [
      { id: 'cd-east', name: '成都东站', area: '成华区', areaIds: ['chunxi', 'panda', 'oldtown'], note: '成都主要高铁枢纽之一，适合作为抵离成都的首选站点。' },
      { id: 'cd-south', name: '成都南站', area: '武侯区', areaIds: ['oldtown', 'chunxi'], note: '位于城南，适合市中心与高新方向行程。' },
      { id: 'cd-west', name: '成都西站', area: '青羊区', areaIds: ['oldtown', 'dujiangyan'], note: '位于城西，可作为西部行程的备选站点。', highSpeed: false }
    ],
    hotels: [
      { id: 'cd-temple-house', name: '成都博舍', area: '锦江区太古里', areaIds: ['chunxi'], note: '位于成都太古里旁，适合春熙路商圈行程。' },
      { id: 'cd-niccolo', name: '成都尼依格罗酒店', area: '锦江区春熙路', areaIds: ['chunxi'], note: '位于春熙路商圈，适合市中心步行与购物。' },
      { id: 'cd-shangri-la', name: '成都香格里拉大酒店', area: '锦江区滨江东路', areaIds: ['chunxi', 'oldtown'], note: '靠近合江亭与九眼桥，兼顾老城与锦江夜游。' },
      { id: 'cd-st-regis', name: '成都瑞吉酒店', area: '青羊区太升南路', areaIds: ['chunxi', 'oldtown'], note: '位于市中心，适合春熙路与宽窄巷子两边安排。' },
      { id: 'cd-tibet', name: '成都西藏饭店', area: '金牛区人民北路', areaIds: ['oldtown'], note: '靠近文殊院方向，适合老城北线行程。' }
    ]
  },
  {
    id: 'xian',
    name: '西安',
    aliases: ['西安市', '长安'],
    areas: [
      {
        id: 'citywall',
        name: '城墙与钟鼓楼',
        description: '西安城墙、钟楼、回民街一带',
        aliases: ['西安城墙', '城墙', '钟楼', '西安钟楼', '鼓楼', '西安鼓楼', '回民街', '回民小吃街', '永兴坊', '书院门', '碑林博物馆', '西安碑林博物馆', '小雁塔', '西安博物院']
      },
      {
        id: 'dayan',
        name: '大雁塔与曲江',
        description: '大雁塔、大唐不夜城一带',
        aliases: ['大雁塔', '大慈恩寺', '大唐不夜城', '大唐芙蓉园', '陕西历史博物馆', '陕历博', '曲江池', '曲江池遗址公园']
      },
      {
        id: 'lintong',
        name: '临潼',
        description: '兵马俑、华清宫一带',
        aliases: ['秦始皇兵马俑', '兵马俑', '秦始皇帝陵博物院', '华清宫', '华清池', '骊山', '长恨歌']
      }
    ],
    stations: [
      { id: 'xa-north', name: '西安北站', area: '未央区', areaIds: ['citywall', 'dayan', 'lintong'], note: '西安主要高铁枢纽，适合作为抵离西安的首选站点。' },
      { id: 'xa-station', name: '西安站', area: '新城区', areaIds: ['citywall'], note: '位于老城北侧，靠近城墙与钟鼓楼方向。', highSpeed: false }
    ],
    hotels: [
      { id: 'xa-bell-tower', name: '西安钟楼饭店', area: '碑林区钟楼', areaIds: ['citywall'], note: '位于钟楼旁，适合城墙内老城行程。' },
      { id: 'xa-sofitel-legend', name: '西安索菲特传奇酒店', area: '新城区东新街', areaIds: ['citywall'], note: '位于明城墙内，去钟楼与永兴坊方便。' },
      { id: 'xa-westin', name: '西安威斯汀大酒店', area: '雁塔区慈恩路', areaIds: ['dayan'], note: '靠近大雁塔，适合大雁塔与曲江行程。' },
      { id: 'xa-angsana-lintong', name: '西安临潼悦椿温泉酒店', area: '临潼区凤凰大道', areaIds: ['lintong'], note: '位于临潼，适合兵马俑与华清宫的一天。' }
    ]
  },
  {
    id: 'chongqing',
    name: '重庆',
    aliases: ['重庆市', '山城'],
    areas: [
      {
        id: 'jiefangbei',
        name: '渝中半岛',
        description: '解放碑、洪崖洞、朝天门一带',
        aliases: ['解放碑', '洪崖洞', '长江索道', '十八梯', '朝天门', '来福士', '重庆来福士', '李子坝', '李子坝轻轨站', '鹅岭二厂', '山城步道', '八一好吃街']
      },
      {
        id: 'shapingba',
        name: '沙坪坝',
        description: '磁器口、歌乐山一带',
        aliases: ['磁器口', '磁器口古镇', '歌乐山', '渣滓洞', '白公馆', '三峡广场']
      },
      {
        id: 'nanan',
        name: '南岸',
        description: '南山、南滨路、弹子石一带',
        aliases: ['南山一棵树', '一棵树观景台', '龙门浩老街', '弹子石老街', '南滨路', '黄桷垭老街']
      },
      {
        id: 'wulong',
        name: '武隆山水',
        description: '天生三桥、仙女山一带',
        aliases: ['武隆天生三桥', '天生三桥', '仙女山', '仙女山国家森林公园', '龙水峡地缝', '芙蓉洞']
      }
    ],
    stations: [
      { id: 'cq-north', name: '重庆北站', area: '渝北区', areaIds: ['jiefangbei', 'shapingba', 'nanan', 'wulong'], note: '重庆主要铁路枢纽之一，适合作为抵离重庆的首选站点。' },
      { id: 'cq-west', name: '重庆西站', area: '沙坪坝区', areaIds: ['shapingba', 'jiefangbei'], note: '位于沙坪坝区，适合渝西方向与沙坪坝行程。' },
      { id: 'cq-shapingba', name: '沙坪坝站', area: '沙坪坝区', areaIds: ['shapingba', 'jiefangbei'], note: '位于沙坪坝核心区，成渝方向常用。' }
    ],
    hotels: [
      { id: 'cq-raffles', name: '重庆来福士洲际酒店', area: '渝中区朝天门', areaIds: ['jiefangbei'], note: '位于朝天门，适合渝中半岛与两江夜景行程。' },
      { id: 'cq-westin', name: '重庆解放碑威斯汀酒店', area: '渝中区解放碑', areaIds: ['jiefangbei'], note: '位于解放碑商圈，适合步行探索渝中。' },
      { id: 'cq-regent', name: '重庆丽晶酒店', area: '江北区江北嘴', areaIds: ['jiefangbei'], note: '位于江北嘴，隔江可看渝中半岛夜景。' },
      { id: 'cq-sheraton', name: '重庆喜来登大酒店', area: '南岸区南滨路', areaIds: ['nanan'], note: '位于南滨路，适合南岸与江景行程。' }
    ]
  },
  {
    id: 'nanjing',
    name: '南京',
    aliases: ['南京市', '金陵'],
    areas: [
      {
        id: 'zhongshan',
        name: '钟山风景区',
        description: '中山陵、明孝陵、南京博物院一带',
        aliases: ['中山陵', '明孝陵', '美龄宫', '音乐台', '灵谷寺', '南京博物院']
      },
      {
        id: 'qinhuai',
        name: '秦淮与老城',
        description: '夫子庙、老门东、中华门一带',
        aliases: ['夫子庙', '夫子庙秦淮风光带', '秦淮河', '老门东', '瞻园', '中华门', '中华门瓮城', '南京城墙', '大报恩寺']
      },
      {
        id: 'xuanwu',
        name: '玄武湖与鸡鸣寺',
        description: '玄武湖、鸡鸣寺、总统府一带',
        aliases: ['玄武湖', '鸡鸣寺', '南京总统府', '总统府', '六朝博物馆', '1912街区', '南京1912街区']
      },
      {
        id: 'hexi',
        name: '河西',
        description: '纪念馆、南京眼一带',
        aliases: ['侵华日军南京大屠杀遇难同胞纪念馆', '南京大屠杀遇难同胞纪念馆', '南京云锦博物馆', '保利大剧院', '南京眼', '南京奥体中心']
      }
    ],
    stations: [
      { id: 'nj-south', name: '南京南站', area: '雨花台区', areaIds: ['zhongshan', 'qinhuai', 'xuanwu', 'hexi'], note: '南京主要高铁枢纽，适合作为抵离南京的首选站点。' },
      { id: 'nj-station', name: '南京站', area: '玄武区', areaIds: ['xuanwu', 'zhongshan'], note: '紧邻玄武湖，靠近玄武湖与钟山方向。' }
    ],
    hotels: [
      { id: 'nj-jinling', name: '南京金陵饭店', area: '鼓楼区新街口', areaIds: ['xuanwu', 'qinhuai'], note: '位于新街口，去总统府与夫子庙都方便。' },
      { id: 'nj-dongjiao', name: '南京东郊国宾馆', area: '玄武区紫金山', areaIds: ['zhongshan'], note: '位于紫金山麓，适合钟山风景区行程。' },
      { id: 'nj-lalu', name: '南京涵碧楼酒店', area: '建邺区扬子江大道', areaIds: ['hexi'], note: '位于河西滨江，适合河西与江景行程。' },
      { id: 'nj-gunandu', name: '南京古南都饭店', area: '鼓楼区广州路', areaIds: ['xuanwu', 'zhongshan'], note: '靠近鼓楼与鸡鸣寺方向，适合老城与钟山两地安排。' }
    ]
  },
  {
    id: 'suzhou',
    name: '苏州',
    aliases: ['苏州市', '姑苏'],
    areas: [
      {
        id: 'gusu',
        name: '姑苏古城',
        description: '拙政园、平江路、山塘街一带',
        aliases: ['拙政园', '苏州博物馆', '苏州博物馆本馆', '狮子林', '平江路', '平江历史街区', '观前街', '留园', '虎丘', '山塘街', '七里山塘', '网师园', '沧浪亭', '盘门', '寒山寺']
      },
      {
        id: 'jinji',
        name: '金鸡湖',
        description: '东方之门、李公堤一带',
        aliases: ['金鸡湖', '东方之门', '李公堤', '诚品生活苏州', '月光码头', '苏州中心', '苏州文化艺术中心']
      },
      {
        id: 'zhouzhuang',
        name: '周庄古镇',
        description: '周庄、双桥、沈厅一带',
        aliases: ['周庄', '周庄古镇', '沈厅', '双桥']
      },
      {
        id: 'tongli',
        name: '同里古镇',
        description: '同里、退思园一带',
        aliases: ['同里', '同里古镇', '退思园']
      }
    ],
    stations: [
      { id: 'sz-station', name: '苏州站', area: '姑苏区', areaIds: ['gusu'], note: '位于姑苏区，适合以古城园林为主的行程。' },
      { id: 'sz-north', name: '苏州北站', area: '相城区', areaIds: ['gusu', 'jinji'], note: '位于相城区，是京沪高铁常用站点。' },
      { id: 'sz-sip', name: '苏州园区站', area: '工业园区', areaIds: ['jinji'], note: '位于工业园区，靠近金鸡湖一带。' }
    ],
    hotels: [
      { id: 'sz-nanyuan', name: '苏州南园宾馆', area: '姑苏区带城桥路', areaIds: ['gusu'], note: '靠近网师园，适合姑苏古城园林行程。' },
      { id: 'sz-intercontinental', name: '苏州洲际酒店', area: '工业园区旺墩路', areaIds: ['jinji'], note: '位于金鸡湖畔，适合湖畔与园区行程。' },
      { id: 'sz-w', name: '苏州W酒店', area: '工业园区星港街', areaIds: ['jinji'], note: '位于金鸡湖西岸，适合金鸡湖夜景。' }
    ]
  },
  {
    id: 'yangzhou',
    name: '扬州',
    aliases: ['扬州市'],
    areas: [
      {
        id: 'shouxihu',
        name: '蜀冈—瘦西湖',
        description: '瘦西湖、大明寺、文汇阁一带',
        aliases: ['瘦西湖', '瘦西湖风景区', '瘦西湖景区', '大明寺', '平山堂', '鉴真纪念堂', '文汇阁']
      },
      {
        id: 'sanwan',
        name: '三湾与大运河',
        description: '三湾公园、中国大运河博物馆、扬州非遗珍宝馆一带',
        aliases: ['三湾公园', '扬州三湾公园', '三湾生态湿地公园', '中国大运河博物馆', '扬州中国大运河博物馆', '大运河博物馆', '扬州非遗珍宝馆', '非遗珍宝馆']
      },
      {
        id: 'dongguan',
        name: '东关街与古城',
        description: '东关街、个园、南河下历史文化街区一带',
        aliases: ['东关街', '东关历史文化旅游区', '个园', '南河下', '南河下历史文化街区']
      }
    ],
    stations: [
      { id: 'yz-east', name: '扬州东站', area: '广陵区生态科技新城', areaIds: ['sanwan', 'dongguan', 'shouxihu'], note: '扬州主要高铁站，位于城东，去三湾、东关街与瘦西湖均需市内接驳。' },
      { id: 'yz-station', name: '扬州站', area: '邗江区', areaIds: ['shouxihu', 'dongguan'], note: '位于城西，靠近蜀冈—瘦西湖方向，以普速列车为主。', highSpeed: false }
    ],
    hotels: [
      { id: 'yz-shouxihu', name: '扬州瘦西湖温泉度假村', area: '邗江区瘦西湖畔', areaIds: ['shouxihu'], note: '靠近瘦西湖，适合以湖上园林和蜀冈行程为主的住宿。' },
      { id: 'yz-changle', name: '扬州东关街长乐客栈', area: '广陵区东关街', areaIds: ['dongguan'], note: '位于东关街一带，适合步行逛古城与个园。' },
      { id: 'yz-shangri-la', name: '扬州香格里拉大酒店', area: '邗江区文昌西路', areaIds: ['shouxihu', 'dongguan'], note: '位于文昌西路，去瘦西湖与老城可乘市内交通。' }
    ]
  },
  {
    id: 'xiamen',
    name: '厦门',
    aliases: ['厦门市', '鹭岛'],
    areas: [
      {
        id: 'gulangyu',
        name: '鼓浪屿',
        description: '日光岩、菽庄花园、龙头路一带',
        aliases: ['鼓浪屿', '日光岩', '菽庄花园', '皓月园', '风琴博物馆', '八卦楼', '龙头路']
      },
      {
        id: 'siming',
        name: '思明海滨',
        description: '厦门大学、沙坡尾、环岛路一带',
        aliases: ['厦门大学', '南普陀寺', '沙坡尾', '曾厝垵', '环岛路', '中山路', '中山路步行街', '胡里山炮台', '厦门园林植物园']
      },
      {
        id: 'jimei',
        name: '集美学村',
        description: '集美学村、鳌园、园博苑一带',
        aliases: ['集美学村', '集美鳌园', '鳌园', '陈嘉庚纪念馆', '厦门园林博览苑', '园博苑']
      }
    ],
    stations: [
      { id: 'xm-north', name: '厦门北站', area: '集美区', areaIds: ['jimei', 'siming', 'gulangyu'], note: '厦门主要高铁枢纽，适合作为抵离厦门的首选站点。' },
      { id: 'xm-station', name: '厦门站', area: '思明区', areaIds: ['siming', 'gulangyu'], note: '位于思明区，靠近市中心与轮渡方向。' }
    ],
    hotels: [
      { id: 'xm-lujiang', name: '厦门鹭江宾馆', area: '思明区鹭江道', areaIds: ['siming', 'gulangyu'], note: '位于鹭江道，正对鼓浪屿方向，适合老城与海岛行程。' },
      { id: 'xm-waldorf', name: '厦门华尔道夫酒店', area: '思明区', areaIds: ['siming'], note: '位于思明区，适合偏好舒适型住宿的市中心行程。' },
      { id: 'xm-gulangyu-garden', name: '厦门鼓浪屿海上花园酒店', area: '思明区鼓浪屿', areaIds: ['gulangyu'], note: '位于鼓浪屿，适合把海岛安排成慢节奏的一天。' },
      { id: 'xm-jimei-hojo', name: '厦门集美湖豪生大酒店', area: '集美区', areaIds: ['jimei'], note: '位于集美区，适合集美学村与园博苑行程。' }
    ]
  },
  {
    id: 'changsha',
    name: '长沙',
    aliases: ['长沙市', '星城'],
    areas: [
      {
        id: 'wuyi',
        name: '五一广场与湘江边',
        description: '五一广场、太平老街、坡子街一带',
        aliases: ['五一广场', '太平老街', '太平街', '坡子街', '黄兴路步行街', '黄兴步行街', '天心阁', '长沙IFS', 'IFS国金中心', '杜甫江阁', '湘江风光带']
      },
      {
        id: 'yuelu',
        name: '岳麓山与橘子洲',
        description: '岳麓山、岳麓书院、橘子洲一带',
        aliases: ['岳麓山', '岳麓书院', '爱晚亭', '湖南大学', '橘子洲', '橘子洲头', '岳麓山风景名胜区']
      },
      {
        id: 'kaifu',
        name: '开福',
        description: '湖南博物院、烈士公园一带',
        aliases: ['湖南省博物馆', '湖南博物院', '烈士公园', '开福寺', '潮宗街', '长沙滨江文化园', '三馆一厅']
      }
    ],
    stations: [
      { id: 'cs-south', name: '长沙南站', area: '雨花区', areaIds: ['wuyi', 'yuelu', 'kaifu'], note: '长沙主要高铁枢纽，适合作为抵离长沙的首选站点。' },
      { id: 'cs-station', name: '长沙站', area: '芙蓉区', areaIds: ['wuyi', 'kaifu'], note: '位于芙蓉区，靠近五一广场与开福方向。', highSpeed: false }
    ],
    hotels: [
      { id: 'cs-niccolo', name: '长沙尼依格罗酒店', area: '芙蓉区五一广场', areaIds: ['wuyi'], note: '位于五一广场商圈，适合市中心步行与夜游。' },
      { id: 'cs-grand-hyatt', name: '长沙君悦酒店', area: '天心区湘江中路', areaIds: ['wuyi', 'yuelu'], note: '位于湘江边，兼顾五一商圈与橘子洲方向。' },
      { id: 'cs-st-regis', name: '长沙瑞吉酒店', area: '雨花区运达中央广场', areaIds: ['wuyi'], note: '位于雨花区运达中央广场，适合偏好舒适型住宿的行程。' },
      { id: 'cs-hunan', name: '湖南宾馆', area: '芙蓉区营盘东路', areaIds: ['kaifu', 'wuyi'], note: '靠近烈士公园与开福方向，适合湖南省博物馆行程。' },
      { id: 'cs-meixi-lake', name: '长沙梅溪湖金茂豪华精选酒店', area: '岳麓区梅溪湖', areaIds: ['yuelu'], note: '位于梅溪湖畔，适合以岳麓山与河西为主的行程。' }
    ]
  }
];

const CITY_INDEX = {};
CITIES.forEach((city) => {
  CITY_INDEX[city.id] = city;
});

function getCity(id) {
  return CITY_INDEX[id] || null;
}

function findCity(value) {
  if (!value || typeof value !== 'string') return null;
  const target = value.trim().toLowerCase();
  if (!target) return null;
  if (CITY_INDEX[target]) return CITY_INDEX[target];
  return CITIES.find((city) => {
    if (city.name === value.trim() || city.id === target) return true;
    return city.aliases.indexOf(value.trim()) !== -1;
  }) || null;
}

module.exports = {
  CATALOG_VERSION: '2026.12',
  CITIES,
  getCity,
  findCity
};
