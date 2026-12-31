// Embedded browsers may have no audio device or forbid autoplay until the
// player touches the game frame itself. Keep the ordinary mixer for those
// that support it, and leave the game simulation independent of permission.
export function hasSceneAudio(audio){
  return !audio.unavailable&&typeof audio.ctx?.decodeAudioData==='function';
}

export async function decodeSceneSample(audio,response,signal){
  const data=await response.arrayBuffer();
  signal?.throwIfAborted();
  if(!hasSceneAudio(audio))return null;
  try{return await audio.ctx.decodeAudioData(data);}
  catch(error){
    signal?.throwIfAborted();
    if(!['EncodingError','NotSupportedError'].includes(error.name))throw error;
    return null;
  }
}

export function embeddedAudio(Mixer){
  return class ToyAudio extends Mixer{
    unavailable=false;
    note(){
      this.unavailable=true;
      this.ready=false;
      const slider=globalThis.document?.getElementById('volume');
      const value=globalThis.document?.getElementById('vol-value');
      if(slider){
        slider.disabled=true;
        slider.setAttribute('aria-label','当前浏览器无法播放对局音效');
      }
      if(value)value.textContent='设备不支持音效';
    }
    async resume(){
      if(this.unavailable)return;
      try{
        this.setupContext();
        if(typeof this.ctx?.createStereoPanner!=='function'||!hasSceneAudio(this))return this.note();
      }catch{this.note();return;}
      if(this.ctx.state==='running')return;
      // Some embedded browsers leave resume() pending before the first
      // gesture. A subsequent click on Resume invokes this method again.
      try{
        Promise.resolve(this.ctx.resume()).catch(error=>{
          if(error.name!=='NotAllowedError')this.note();
        });
      }catch(error){if(error.name!=='NotAllowedError')this.note();}
    }
    async prepareSamples(){
      if(this.unavailable)return;
      if(!this.ctx)await this.resume();
      if(this.unavailable)return;
      try{await super.prepareSamples();}
      catch(error){
        // Do not hide a broken audio pack or failed integrity check.
        if(!['EncodingError','NotSupportedError'].includes(error.name))throw error;
        this.note();
      }
    }
    prepareWeapon(id){if(!this.unavailable)super.prepareWeapon(id);}
  };
}
