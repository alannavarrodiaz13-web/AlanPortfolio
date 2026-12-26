import {useRef} from "react"
export default function PhotoLicense({label="Photography licence"}){
 const modal=useRef(null)
 return <><button type="button" className="photo-license" onClick={()=>{modal.current.showModal();modal.current.querySelector('.license-close').focus({preventScroll:true})}}>{label}</button><dialog className="license-dialog" aria-label="Personal-use photography licence" ref={modal}>
 <h2>Personal-use photography licence</h2>
 <p>© Alan Navarro. The purchase grants a non-exclusive licence to use your downloaded photograph for personal, non-commercial purposes. Copyright remains with the photographer.</p>
 <ul><li>You may save the photograph on your own devices, use it as a personal wallpaper, or print it for your own home.</li><li>You may not resell, redistribute, sublicense or share the original file, offer it as a download, or make products for sale.</li><li>Commercial use, advertising, business websites, publication and use in AI training require separate written permission.</li><li>Do not remove copyright notices or claim authorship.</li></ul>
 <p>For a commercial licence or other permission, contact <a href="mailto:alannavarrodiaz13@gmail.com">alannavarrodiaz13@gmail.com</a>.</p>
 <button className="license-close" autoFocus type="button" onClick={()=>modal.current.close()}>Close</button></dialog></>
}
