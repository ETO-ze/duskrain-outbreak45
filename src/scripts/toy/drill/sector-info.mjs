// The room needs the spawn names before the selected map has loaded.
const extras=typeof __TOY_EXTRA_SECTORS__==='undefined'?{}:__TOY_EXTRA_SECTORS__;
const names={map34:'圣诞游乐场',wind:'风洞训练室',...extras};
export const sectorIds=Object.keys(names);
export const activeSector=id=>sectorIds.includes(id)?id:'map34';
export const sectorName=id=>names[activeSector(id)];
export const extraSites={plaza:'队伍起点',north:'北侧据点',east:'东侧据点',south:'南侧据点',west:'西侧据点',lookout:'瞭望点'};
export const sites={
  ...Object.fromEntries(Object.keys(extras).map(id=>[id,extraSites])),
  map34:{plaza:'圣诞广场',bridge:'断桥南端',station:'树旁站台',parasols:'双环伞',gallery:'北侧长廊',terrace:'主楼天台',east:'东侧高台'},
  wind:{plaza:'一层大厅',south:'南侧通道',north:'北侧风口',east:'东侧平台',bridge:'上层连廊',terrace:'中央环台',gallery:'外侧窗沿'}
};
