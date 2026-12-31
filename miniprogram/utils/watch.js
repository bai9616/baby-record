// R-052. Editorial preview from 02a9bdb, vaccine-v3 section 5.8.
const data={
  "version": "2026-12-28.2",
  "reviewStatus": "editorial_review_only",
  "trigger": "saved_actual_today_explicit_site_new_entry_only",
  "common": {
    "onSite": "接种后在现场留观至少30分钟，有任何不适立即告诉医护人员。无异常再离开。",
    "emergency": "呼吸困难、口唇发紫、面部或喉咙突然肿胀、抽搐、突然瘫软或叫不醒，或发热伴按压不褪色的皮疹，立即呼救。还在门诊就喊医护人员，离开后立即拨打120。",
    "urgent": "未满3个月体温达到38℃，或3至6个月达到39℃，应立即就医。任何年龄如反复呕吐、明显少尿、拒奶、精神很差或持续哭闹难以安抚，也要马上就医，不必等到体温升高。",
    "consult": "发热持续不退、局部红肿扩大、出现新皮疹或症状越来越重，及时就医并告知接种单位。说清疫苗名称、实种时间和症状开始时间。",
    "home": "轻微不适且精神、进食尚好时，让孩子休息，按平常方式喂奶或提供适龄饮品，留意体温、精神、吃奶和尿量。不自行预防性使用退热药。",
    "context": "这些是可能出现的表现。接种后出现症状也可能与其他疾病有关，不能只凭时间判断原因。任何时候出现危险信号都要立即处理。",
    "sourceIds": [
      "R01",
      "R02",
      "R03",
      "R04",
      "R05",
      "R06",
      "R07",
      "R17",
      "R19"
    ],
    "historySite": "接种当时应在门诊留观至少30分钟。此处是历史记录，不重新计时。",
    "recordHint": "可以记下症状开始时间、体温和孩子的精神、进食情况。如需紧急帮助，先就医，不必先填记录。",
    "heading": "接种后观察",
    "mayCall": "拨打 120（中国内地）",
    "offline": "出现危险信号请先求助，不用等待记录保存。"
  },
  "cards": {
    "opt_five": {
      "title": "五联",
      "watch": "前1至2天",
      "possible": "针口疼痛、红肿，可能发热、哭闹增多、吃得少。",
      "action": "轻微针口不适可用干净凉湿毛巾轻敷。",
      "priority": "urgentSignsFirst",
      "sourceIds": [
        "R05",
        "R15",
        "R16",
        "R07"
      ],
      "urgent": "持续哭闹哄不好或整条肢体明显肿胀时马上就医。"
    },
    "opt_four": {
      "title": "四联 DTaP-Hib",
      "watch": "前1至2天",
      "possible": "针口红肿或疼痛，可能发热、烦躁、食欲下降。",
      "action": "留意精神和进食。",
      "priority": "urgentSignsFirst",
      "sourceIds": [
        "R05",
        "R15"
      ],
      "urgent": "宝宝突然瘫软、反应很差时立即呼救。"
    },
    "DTaP": {
      "title": "百白破",
      "watch": "前1至2天",
      "possible": "针口肿痛、发热、烦躁、疲倦或食欲下降。",
      "action": "请留意精神、进食和体温，向接种门诊咨询持续的不适。",
      "priority": "urgentSignsFirst",
      "sourceIds": [
        "R05",
        "R15"
      ],
      "urgent": "若持续哭闹难安抚或接种侧整条肢体明显肿胀，马上就医。"
    },
    "opt_rota": {
      "title": "口服轮状病毒疫苗",
      "watch": "任何时候都要留意，尤其是第1、2剂后的一周",
      "possible": "可能短暂烦躁、轻微腹泻或呕吐。注意吃奶、精神和尿量。",
      "priority": "urgentSignsFirst",
      "sourceIds": [
        "R05",
        "R17",
        "R18",
        "R04"
      ],
      "urgent": "若一阵阵剧烈哭闹、蜷腿像肚子痛，或反复呕吐、便血、突然虚弱，立即去儿科急诊排查肠套叠。不要等到便血，也不要等下次提醒。任何剂次后都要留意。",
      "action": "留意吃奶、呕吐和尿量。就诊时告诉医生口服轮状疫苗的日期。"
    },
    "BCG": {
      "title": "卡介苗",
      "watch": "常在接种后2至4周出现局部变化",
      "possible": "针口可出现小硬结，随后形成小脓疱、破溃、结痂，逐渐愈合。",
      "action": "保持局部清洁干燥，不挤、不抠痂，不自行涂药或消毒。溃疡扩大、同侧腋下包块明显增大或破溃，尽快到医院检查。",
      "priority": "standard",
      "sourceIds": [
        "R08",
        "R09"
      ]
    },
    "MMR": {
      "title": "麻腮风",
      "watch": "当天看针口，第7至10天也要留意",
      "possible": "针口可能疼痛、发红。部分孩子约一周后会发热或出现淡红色皮疹。",
      "action": "出疹时联系医生，尤其伴发热时应及时就诊。",
      "priority": "urgentSignsFirst",
      "sourceIds": [
        "R05",
        "R06"
      ],
      "urgent": "发热伴按压不褪色的皮疹立即呼救。"
    },
    "VAR": {
      "title": "水痘",
      "watch": "前几天看针口，第5至26天也可能出疹",
      "possible": "针口可能红肿、疼痛，也可能发热。部分孩子稍晚出现少量水疱样皮疹。",
      "action": "出现水疱样皮疹请联系医生，说明接种日期。出疹原因需由医生判断。",
      "priority": "standard",
      "sourceIds": [
        "R05",
        "R06"
      ]
    },
    "HB": {
      "title": "乙肝",
      "watch": "前1至2天",
      "possible": "针口疼痛，部分孩子会发热或显得疲倦。",
      "action": "新生儿尤其要看吃奶和精神。",
      "priority": "urgentSignsFirst",
      "sourceIds": [
        "R04",
        "R05"
      ],
      "urgent": "未满3个月体温达到38℃立即就医。"
    },
    "IPV": {
      "title": "脊灰灭活 IPV",
      "watch": "前1至2天",
      "possible": "针口疼痛、发红或出现硬结，也可能短暂发热。",
      "action": "轻微针口不适可用干净凉湿毛巾轻敷，红肿不断扩大时及时就医。",
      "priority": "standard",
      "sourceIds": [
        "R10"
      ]
    },
    "OPV": {
      "title": "口服脊灰 bOPV",
      "watch": "接种后头几天",
      "possible": "可能短暂发热、恶心、呕吐或腹泻。",
      "action": "如果服苗后很快吐出，告诉接种医生，由门诊判断如何处理。",
      "priority": "urgentSignsFirst",
      "sourceIds": [
        "R10"
      ],
      "urgent": "反复呕吐或尿量明显减少要马上就医。"
    },
    "MA": {
      "title": "A群、A+C群流脑多糖",
      "watch": "前1至2天",
      "possible": "针口可能发红、疼痛或有触痛，也可能短暂发热。",
      "action": "观察红肿范围和孩子精神。",
      "priority": "urgentSignsFirst",
      "sourceIds": [
        "R11",
        "R20"
      ],
      "urgent": "发热伴按压不褪色的皮疹立即呼救。"
    },
    "opt_men": {
      "title": "流脑结合疫苗",
      "watch": "接种后头几天",
      "possible": "针口可能发红、疼痛。部分产品接种后还可能头痛、疲倦。",
      "action": "具体产品和群别请向门诊核对，观察局部及精神状态。",
      "priority": "standard",
      "sourceIds": [
        "R05",
        "R11"
      ]
    },
    "JEL": {
      "title": "乙脑减毒活或灭活",
      "watch": "接种后头几天，之后有新症状仍需留意",
      "possible": "可能有针口疼痛、短暂发热或皮疹。",
      "action": "记录出疹时间和体温，出现皮疹及时咨询医生。",
      "priority": "urgentSignsFirst",
      "sourceIds": [
        "R12"
      ],
      "urgent": "抽搐、意识异常立即呼救。"
    },
    "HAL": {
      "title": "甲肝减毒活",
      "watch": "接种后头几天",
      "possible": "针口可能疼痛，部分孩子短暂发热或出疹。",
      "action": "留意体温和精神，出现皮疹及时咨询医生。",
      "priority": "standard",
      "sourceIds": [
        "R13"
      ]
    },
    "HAI": {
      "title": "甲肝灭活",
      "watch": "接种后头几天",
      "possible": "针口可能疼痛、红肿，也可能短暂发热或吃得少。",
      "action": "观察吃奶、精神和局部变化，症状加重及时就诊。",
      "priority": "standard",
      "sourceIds": [
        "R05",
        "R13"
      ]
    },
    "opt_hib": {
      "title": "Hib结合",
      "watch": "前1至2天",
      "possible": "针口发红、发热或肿胀，也可能出现全身发热。",
      "action": "轻微针口不适可用干净凉湿毛巾轻敷，留意局部范围是否扩大。",
      "priority": "standard",
      "sourceIds": [
        "R05"
      ]
    },
    "opt_pcv": {
      "title": "肺炎球菌结合疫苗（含13价）",
      "watch": "前1至2天",
      "possible": "针口可能红肿或痛，孩子可能发热、烦躁、疲倦或吃得少。",
      "action": "请留意精神、进食和体温，向接种门诊咨询持续的不适。",
      "priority": "urgentSignsFirst",
      "sourceIds": [
        "R05"
      ],
      "urgent": "观察体温与精神，哭闹难以安抚或拒奶应马上就医。"
    },
    "opt_ppv23": {
      "title": "23价肺炎球菌多糖",
      "watch": "接种后头几天",
      "possible": "可能有针口红痛、发热、疲倦或肌肉酸痛。",
      "action": "休息并观察红肿范围，局部反应明显加重时及时就诊。",
      "priority": "standard",
      "sourceIds": [
        "R05"
      ]
    },
    "opt_ev71": {
      "title": "EV-A71灭活",
      "watch": "接种后头几天",
      "possible": "针口可有红肿、硬结和触痛，也可能出现发热、烦躁、食欲下降或腹泻。",
      "action": "请留意精神、进食和体温，向接种门诊咨询持续的不适。",
      "priority": "urgentSignsFirst",
      "sourceIds": [
        "R14"
      ],
      "urgent": "有腹泻时观察尿量，精神差、反复呕吐或少尿时马上就医。"
    },
    "opt_flu": {
      "title": "流感灭活（注射）",
      "watch": "前1至2天",
      "possible": "针口可能疼痛、红肿，也可能发热、头痛或肌肉酸痛。",
      "action": "让孩子休息，留意体温。接种途径不明时先核对是否为鼻喷。",
      "priority": "standard",
      "sourceIds": [
        "R05"
      ]
    },
    "opt_flu_nasal": {
      "title": "流感减毒活（鼻喷）",
      "watch": "接种后头几天",
      "possible": "可能流鼻涕、鼻塞或头痛。",
      "action": "请留意精神、进食和体温，向接种门诊咨询持续的不适。",
      "priority": "urgentSignsFirst",
      "sourceIds": [
        "R05"
      ],
      "urgent": "若出现喘鸣及时就医，出现呼吸困难立即呼救。"
    },
    "HPV2": {
      "title": "HPV疫苗",
      "watch": "留观期间及接种后头几天",
      "possible": "针口可能红肿或痛，也可能头痛、发热。接种时或接种后可能晕厥。",
      "action": "留观时坐稳。头晕、眼前发黑时马上告诉医护人员，避免独自站起跌倒。",
      "priority": "standard",
      "sourceIds": [
        "R01",
        "R05"
      ]
    }
  },
  "byProduct": {
    "opt_five": "opt_five",
    "opt_four": "opt_four",
    "DTaP": "DTaP",
    "opt_rota": "opt_rota",
    "opt_rota1": "opt_rota",
    "opt_rota3": "opt_rota",
    "opt_rota5": "opt_rota",
    "opt_rota6": "opt_rota",
    "BCG": "BCG",
    "MMR": "MMR",
    "VAR": "VAR",
    "opt_var": "VAR",
    "HB": "HB",
    "IPV": "IPV",
    "opt_ipv": "IPV",
    "OPV": "OPV",
    "MA": "MA",
    "MAC": "MA",
    "opt_men": "opt_men",
    "opt_men4": "opt_men",
    "JEL": "JEL",
    "JEI": "JEL",
    "opt_jei": "JEL",
    "HAL": "HAL",
    "HAI": "HAI",
    "opt_hav": "HAI",
    "opt_hib": "opt_hib",
    "opt_pcv": "opt_pcv",
    "opt_pcv13": "opt_pcv",
    "opt_ppv23": "opt_ppv23",
    "opt_ev71": "opt_ev71",
    "opt_flu": "opt_flu",
    "opt_flu_nasal": "opt_flu_nasal",
    "HPV2": "HPV2",
    "opt_hpv_other": "HPV2"
  },
  "unknown": "暂未核对疫苗品种。请查看接种证或咨询接种门诊。出现危险信号先就医。",
  "rules": {
    "source": "actualProduct",
    "scope": "child_and_explicit_visit_then_event",
    "history": "no_retrigger_show_details",
    "sameVisit": "merge_common_preserve_specific",
    "fallback": "common_and_unknown_if_unverified",
    "autoNotify": false,
    "medicalDiagnosis": false,
    "immediate": "new_event_and_entry_site_and_actual_today_and_save_succeeded",
    "unknownTime": "no_countdown",
    "rank": [
      "emergency",
      "productUrgent",
      "infantUrgent",
      "consult",
      "possible",
      "care"
    ],
    "input": "actualProductKey",
    "requiresAccountForGenericSafety": false,
    "refresh": "latest_reviewed_safety_keep_event_version",
    "knownFamilyOnly": "allow_confirmed_family_and_route_for_observation_only",
    "mergeDuplicateText": true,
    "unknownProductAutoGuess": false
  },
  "timingHints": {
    "BCG": {
      "anchor": "actualDate",
      "unit": "week",
      "from": 2,
      "to": 4
    },
    "MMR": {
      "anchor": "actualDate",
      "unit": "day",
      "from": 7,
      "to": 10
    },
    "VAR": {
      "anchor": "actualDate",
      "unit": "day",
      "from": 5,
      "to": 26
    },
    "opt_rota": {
      "anchor": "actualDate",
      "unit": "day",
      "from": 0,
      "to": 7,
      "emphasisDoses": [
        1,
        2
      ],
      "keepWarningsAlways": true
    }
  },
  "timingUse": "仅用于详情中显示重点时段。所有品种的警示常驻；无实种日不计算。不得在窗口结束时提示已安全。"
}
const ids={hepb:'HB',bcg:'BCG',ipv:'IPV',bopv:'OPV',dtap:'DTaP',mmr:'MMR',mena:'MA',menac:'MAC'}
function card(event){
  if(!event.done||!/^\d{4}-\d{2}-\d{2}$/.test(event.date))return null
  const id=event.id||''
  const product=ids[id.replace(/\d+$/,'')]||id
  const key=event.kind==='custom'||id==='opt_flu'||!Object.prototype.hasOwnProperty.call(data.byProduct,product)?'':data.byProduct[product]
  const info=data.cards[key]||{possible:data.unknown}
  const hint=data.timingHints[key]
  const scale=hint?.unit==='week'?7:1
  const days=[0]
  if(hint)for(let i=hint.from*scale;i<=hint.to*scale;i++)days.push(i)
  else if(info.watch==='前1至2天')days.push(1,2)
  const start=Date.parse(event.date+'T00:00:00Z')
  if(!Number.isFinite(start)||new Date(start).toISOString().slice(0,10)!==event.date)return null
  return {...info,name:event.name,date:event.date,dates:[...new Set(days)].map(d=>new Date(start+d*86400000).toISOString().slice(0,10))}
}
// PF 2026-12-31: editorial timing is not approved for the calendar.
function confirmedCard(event){
  if(!event.done||!/^\d{4}-\d{2}-\d{2}$/.test(event.date))return null
  const t=Date.parse(event.date+'T00:00:00Z')
  if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==event.date)return null
  return {name:event.name,date:event.date,dates:[event.date]}
}
// PF R4: Only the common reminder and the recorded date are approved for display.
const genericHint='打完留意发热、接种处红肿，不舒服及时就医'
module.exports={card,confirmedCard,common:data.common,genericHint}
