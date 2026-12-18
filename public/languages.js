'use strict';
// Only the reporting form is translated. Preserve all inputs when switching languages.
(() => {
  const form = document.querySelector('#tab-bystander');
  const language = form.querySelector('#language');
  const fields = ['h2','p:first-of-type','h3:nth-of-type(1)','#by-gps','#km-label',
    'h3:nth-of-type(2)','h3:nth-of-type(3)','h3:nth-of-type(4)',
    '[data-v="true"]','[data-v="false"]','[data-v="null"]','[data-v="3"]','#by-send'];
  const groups = fields.map(selector => form.querySelectorAll(selector));
  const labels = {
    en: groups.map(nodes => nodes[0].textContent),
    ta: ['உதவுங்கள்','இது பயிற்சி மட்டுமே. அவசர சேவைக்கு தகவல் செல்லாது.',
      '1. அவர்கள் எங்கே உள்ளனர்?','என் இருப்பிடத்தைப் பயன்படுத்து','அல்லது சாலையின் கி.மீ. எண்ணை உள்ளிடவும்',
      '2. அவர்கள் விழித்துப் பேசுகிறார்களா?','3. அதிக இரத்தப்போக்கு உள்ளதா?','எத்தனை பேர் காயமடைந்துள்ளனர்?',
      'ஆம்','இல்லை','தெரியவில்லை','3 அல்லது அதற்கு மேல்','பயிற்சி அறிக்கையை அனுப்பு'],
    hi: ['मदद करें','यह केवल अभ्यास है। आपातकालीन सेवाओं को सूचना नहीं जाएगी।',
      '1. वे कहाँ हैं?','मेरी लोकेशन लें','या सड़क पर किलोमीटर संख्या भरें',
      '2. क्या वे होश में हैं और बोल रहे हैं?','3. क्या बहुत खून बह रहा है?','कितने लोग घायल हैं?',
      'हाँ','नहीं','पता नहीं','3 या अधिक','अभ्यास रिपोर्ट भेजें'],
    or: ['ସାହାଯ୍ୟ କରନ୍ତୁ','ଏହା କେବଳ ଅଭ୍ୟାସ। ଜରୁରୀ ସେବାକୁ ସୂଚନା ଯିବ ନାହିଁ।',
      '୧. ସେମାନେ କେଉଁଠି ଅଛନ୍ତି?','ମୋ ଅବସ୍ଥାନ ନିଅନ୍ତୁ','କିମ୍ବା ରାସ୍ତାର କିଲୋମିଟର ସଂଖ୍ୟା ଲେଖନ୍ତୁ',
      '୨. ସେମାନେ ସଚେତନ ଅଛନ୍ତି ଓ କଥା କହୁଛନ୍ତି କି?','୩. ପ୍ରବଳ ରକ୍ତସ୍ରାବ ହେଉଛି କି?','କେତେ ଜଣ ଆହତ ହୋଇଛନ୍ତି?',
      'ହଁ','ନା','ଜଣା ନାହିଁ','୩ ବା ଅଧିକ','ଅଭ୍ୟାସ ରିପୋର୍ଟ ପଠାନ୍ତୁ'],
  };
  language.onchange = () => groups.forEach((nodes,i) => nodes.forEach(node => {
    node.lang = language.value;
    node.textContent = labels[language.value][i];
  }));
})();
