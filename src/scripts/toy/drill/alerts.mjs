// Alert and class cues share the match limiter. All weapon sounds use sample banks.
export function alerts(mixer){
  let noise,lastAward=-Infinity;
  const sources=new Set();
  function play(freq,end,amt,len,delay=0,hiss=false){
    const ctx=mixer.ctx;
    if(!noise&&hiss){
      noise=ctx.createBuffer(1,Math.ceil(.56*ctx.sampleRate),ctx.sampleRate);
      const data=noise.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=Math.random()-.5;
    }
    const t=ctx.currentTime+delay;
    let v;
    if(hiss){v=ctx.createBufferSource();v.buffer=noise;}
    else v=ctx.createOscillator();
    const band=hiss?ctx.createBiquadFilter():v;
    if(hiss){band.type='lowpass';v.connect(band);}
    band.frequency.setValueAtTime(freq,t);
    band.frequency.exponentialRampToValueAtTime(end,t+len);
    const gain=ctx.createGain();
    gain.gain.setValueAtTime(.0001,t);
    gain.gain.linearRampToValueAtTime(amt,t+.003);
    gain.gain.exponentialRampToValueAtTime(.0001,t+len);
    sources.add(v);
    v.onended=()=>{sources.delete(v);gain.disconnect();band.disconnect();v.disconnect();};
    band.connect(gain);gain.connect(mixer.mix);v.start(t);v.stop(t+len+.005);
  }
  function medal({kind,chain,finish,first}){
    const t=mixer.ctx.currentTime;
    // One shell can confirm several kills on the same tick. Play one
    // transient and a short rising tail instead of stacking full cues.
    const close=t-lastAward<.075;lastAward=t;
    const tag=kind==='tag',head=kind==='head';
    const tone=tag?311:finish?659:head?880:554;
    const pitch=tone*[1,1.122,1.335,1.498,1.782,2][Math.min(chain-1,5)];
    if(!close){
      play(tag?177:225,tag?32:61,.33,.19);
      play(tag?920:4100,tag?98:760,.36,.115,.009,true);
      play(pitch*1.57,pitch,.16,.15,.02);
      if(tag)play(360,53,.23,.29,.071,true);
      if(head||finish)play(pitch*2.02,pitch*2,.105,.25,.047);
      if(first||finish)play(pitch*1.5,pitch*1.49,.105,.39,.14);
    }
    if(chain>1)play(pitch*1.08,pitch,close?.068:.12,.28,.093+Math.min(5,chain)*.044);
  }
  function event(type,data){
    if(type==='parkEvent')medal(data);
    if(type==='outbreak'||type==='supply'){play(396,550,.32,.24);play(554,762,.26,.34,.18);}
    if(type==='swipe'){play(5200,500,.62,.27,0,true);play(137,91,.45,.21);}
    if(type==='heavyWind'){play(180,64,.25,.23);play(290,1900,.25,.23,0,true);}
    if(type==='heavyStrike'){
      play(4100,180,.61,.26,0,true);play(145,39,data?.56:.26,.28);
      if(data)play(950,95,.48,.19,.025,true);
    }
    if(type==='transformed'||type==='hero'||type==='apex'||type==='dash'){play(90,182,.59,.52);play(380,110,.42,.56,.12,true);}
    if(type==='ultimate'){play(330,330,.18,.22);play(495,495,.17,.32,.13);play(660,660,.14,.53,.26);}
    if(type==='heroCut'&&data.dash){play(400,39,.48,.33);play(880,4600,.39,.22,.012,true);}
    if(type==='heroShot'||type==='heroBlast'){
      const level=data.gain*(type==='heroShot'?.74:.56);
      play(119,34,level,.39);play(4300,187,level,.43,.007,true);play(88,32,level*.66,.46,.045);
    }
    if(type==='heroCharge'){play(184,765,.23,.79);play(420,2140,.15,.53,.065,true);}
    if(type==='rayWarning'){play(470,1630,.22,.4);play(640,1550,.19,.34,.27);}
    if(type==='heroBeam'||type==='deathRay'){
      play(type==='heroBeam'?1750:910,78,.36*data.gain,.27);play(90,38,.51*data.gain,.45);
      play(7800,520,.35*data.gain,.39,.025,true);
    }
    if(type==='heroReload'||type==='apexSwitch'){
      play(3200,670,.36,.105,.025,true);play(1460,470,.19,.08,.154,true);play(312,121,.1,.16,.159);
    }
    if(type==='cured'||type==='serum'){play(490,833,.17,.18);play(690,997,.21,.36,.1);}
    if(type==='hurt'){play(214,52,.65,.4);play(1450,130,.53,.5,0,true);}
    if(type==='windup'){play(200,520,.28,.31);play(1400,2400,.3,.39,0,true);}
    if(type==='pulse'){play(490,42,.6,.55);play(5500,70,.7,.51,.022,true);}
    if(type==='power'){
      const k=data.own?1:.44;
      if(data.strain==='rush'){play(119,49,.5*k,.4);play(900,4400,.41*k,.33,0,true);}
      if(data.strain==='guard'){play(340,88,.63*k,.39);play(890,495,.24*k,.36,.043);play(1430,610,.17*k,.26,.132);}
      if(data.strain==='mist'){play(5750,243,.46*k,.5,0,true);play(760,1480,.1*k,.33);}
      if(data.strain==='howl'){play(97,270,.58*k,.56);play(410,104,.33*k,.4,.11,true);}
      if(data.strain==='spore'){play(350,1490,.22*k,.25);play(5200,227,.46*k,.35,.22,true);}
    }
    if(type==='blocked')play(data.remaining?505:2223,150,.29,.165);
    if(type==='control'&&data.own)play(293,52,.59,.47);
    if(type==='roar'){play(160,46,.64,.51);play(2000,80,.81,.53,0,true);}
    if(type==='pickup'){play(590,750,.32,.12);play(815,990,.21,.22,.09);}
    if(type==='done')play(520,data==='down'?141:1240,.4,.61);
  }
  return {event,stop(){
    for(const v of sources){v.disconnect();try{v.stop();}catch{/* already ended */}}
    sources.clear();lastAward=-Infinity;
  }};
}
