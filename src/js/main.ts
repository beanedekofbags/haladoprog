import { get } from "./util/html.js";
import { easings } from "./util/easings.js";
import { countUpFromZero } from "./util/animation.js";

import { ImageListWithInput } from "./classes/ImageListWithInput.js";
import { ArrowButton } from "./classes/ArrowButton.js";
import { ImageList } from "./classes/ImageList.js";
import { TimeoutAnimation } from "./classes/TimeoutAnimation.js";

// átvihettem volna ezeket CSS-be de mostmár maradnak itt
let errorAnim: { [id: string]: Animation } = {}
let throbberAnim: Animation | undefined;
let resultAnim: { [id: string]: Animation } = {}
let scrollAnim: Animation | undefined;

const errorAnimDuration = 600;
const throbberPopDuration = 300;
const resultsShowDuration = 500;
const valueAnimDuration = 1600;

window.onload = function() {
    
    // űrlap rész
    let uploadForm = get('upload-form') as HTMLFormElement;
    let imgListBox = get('img-list-box')!;
    
    // bemenetes
    let img1 = new ImageListWithInput(1, 'Referenciakép(ek) kiválasztása...').create(imgListBox) as ImageListWithInput;
    let img2 = new ImageListWithInput(2, 'Elemzendő kép(ek) kiválasztása...').create(imgListBox) as ImageListWithInput;
    let imgDesc = get('img-desc') as HTMLInputElement;
    
    // submit rész
    let txtMessage = get('txt-message') as HTMLParagraphElement;
    txtMessage.textContent = "..."
    txtMessage.classList.add('invisible');
    
    let loading = get('loading')!;
    let imgSubmit = get('form-submit') as HTMLInputElement;
    loading.classList.add('invisible');
    let btnCancel = get('btn-cancel') as HTMLButtonElement;
    
    let patternMatchResults: Array<any> = [];
    
    // eredmény rész
    let btnResults = new ArrowButton(-90); // lenyíló menühöz
    let resultsContainer = get('results-container')!;
    let resultsBox = get('results-box')!;
    let resultsContent = get('results-content')!;
    btnResults.toggle(false);
    btnResults.create(get('btn-results-wrapper')!);
    resultsBox.classList.add('invisible');
    
    // eredmény tartalma
    let img3 = new ImageList(3, 'Nincs megjelenítendő kép').create(get('results-img-wrapper')!);
    let imgTitle = get('img-title') as HTMLSpanElement;
    let confidenceValue = get('confidence-value')!;
    let countValue = get('count-value')!;
    let btnDownload = get('btn-download') as HTMLAnchorElement;
    img3.container.classList.add('small')
    
    // eredeti submit szöveg
    const submitText = imgSubmit.value;
    let visitedResults: Array<number> = [];
    
    window.onmousemove = (ev: MouseEvent) => {
        img1.moveWithCursor(ev);
        img2.moveWithCursor(ev);
        img3.moveWithCursor(ev);
    }
    
    let abortController: AbortController;
    btnCancel.onclick = () => {
        abortController?.abort();
    }
    
    uploadForm.onsubmit = async (ev: SubmitEvent) => {
        ev.preventDefault(); // nem valódi submit gomb haha
        abortController = new AbortController();
        
        // alapállapot
        patternMatchResults = []
        imgSubmit.value = ''
        imgSubmit.disabled = true;
        imgSubmit.classList.remove('error');
        loading.classList.remove('invisible');
        txtMessage.classList.add('invisible');
        txtMessage.classList.remove('error');
        btnCancel.disabled = false;
        
        throbberAnim?.cancel();
        throbberAnim = loading.animate([
            { transform: 'scale(0%)', offset: 0.0 },
            { transform: 'scale(100%)', offset: 1.0 }
        ], {
            duration: throbberPopDuration,
            easing: easings.exponential.out
        });
        
        let finished = false;
        try {
            let formData = new FormData();
            
            // kép 1
            for (let img of img1.input.files ?? []) {
                formData.append('img-input-1', img)
            }
            // leírás
            formData.set('img-desc', imgDesc.value)
            // kép 2 (egyenként mennek a fetch-ek, helyzetjelentés miatt)
            let i = 0;
            let img2Files = img2.input.files!;
            do {
                if (img2Files.length > 0) {
                    let img = img2Files[i]!;
                    formData.set('img-input-2', img); // hozzáadja az új képet
                    
                    let cutoffName = img.name.substring(0,31);
                    if (img.name.length > 32) {
                        cutoffName += "..."
                        cutoffName += img.name.substring(img.name.lastIndexOf("."))
                    }
                    
                    txtMessage.textContent = `${cutoffName} feldolgozása...`
                    txtMessage.classList.remove('invisible');
                }
                
                // adatok átadása, lekérése
                let res = await fetch(
                    '/api/vision', {
                        "method": "POST",
                        "body": formData,
                        "signal": abortController.signal
                    }
                );
                
                const json = await res.json();
                if (!res.ok) {
                    let error = new Error(json.description);
                    error.name = "ApiError";
                    throw error;
                }
                
                if (json.data) {
                    patternMatchResults.push(json.data);
                }
                
                i++;
            } while (i < img2Files?.length)
            finished = true;
        }
        catch (error: any) {
            if (error.name != "AbortError") { // AbortError kihagyása, hibát dob, de nekem nem kell hibaként, hiszen csak félbeszakítjuk a feldolgozást
                console.log(error.message);
                errorAnim['tilt']?.cancel();
                errorAnim['color']?.cancel();
                
                errorAnim['tilt'] = imgSubmit.animate([
                    { rotate: '4deg', offset: 0.0 },
                    { rotate: '0deg', offset: 1.0 }
                ],
                {
                    duration: errorAnimDuration,
                    easing: easings.bouncy.out
                });
                imgSubmit.classList.add('error');
                
                txtMessage.classList.add('error');
                txtMessage.textContent = error.name === "ApiError" ? error.message : "Váratlan klienshiba lépett fel!";
                txtMessage.classList.remove('invisible');
            }
            else {
                txtMessage.classList.add('invisible');
            }
        }
        
        // ha van visszaadott érték egyáltalán
        if (patternMatchResults.length > 0 && finished) {
            
            txtMessage.classList.remove('error');
            txtMessage.textContent = "Feldolgozás kész!";
            txtMessage.classList.remove('invisible');
            
            img3.setUrls(img2.input.files);
            
            btnResults.toggle(true);
            
            // animálja az értéket + leteker ha már meg van nyitva az eredmény menü
            visitedResults = [];
            if (btnResultsShow) {
                animateResults(patternMatchResults![img3.page]);
                resultsContainer.scrollIntoView({ behavior: "smooth" });
            }
            else {
                btnResultsShow = true;
                resultsToggle();
            }
            
            // letöltési link
            let blob = new Blob([JSON.stringify(patternMatchResults, null, 2)], { type: "application/json" });
            let blobUrl = window.URL.createObjectURL(blob);
            btnDownload.href = blobUrl;
            btnDownload.download = 'results.json';
        }
        else {
            btnResultsShow = false;
            resultsToggle();
        }
        
        btnCancel.disabled = true;
        throbberAnim?.cancel()
        throbberAnim = loading.animate([
            { transform: 'scale(0%)', offset: 1.0 }
        ], {
            duration: throbberPopDuration,
            easing: easings.exponential.in
        })
        throbberAnim.onfinish = () => {
            loading.classList.add('invisible');
            imgSubmit.value = submitText;
            imgSubmit.disabled = false;
        }
    }
    
    let btnResultsShow = false;
    let paddingTop = resultsBox.style.paddingTop;
    let paddingBottom = resultsBox.style.paddingBottom;
    
    let confidenceAnim = new TimeoutAnimation();
    let countAnim = new TimeoutAnimation();
    
    let animateResults = (r: any) => {
        // már látogatott oldalaknál nem játsza le újra az animációt
        if (!visitedResults.includes(img3.page)) {
            
            // animáció félbeszakítása ...
            confidenceAnim.cancel();
            countAnim.cancel();
            // ... hozzárendelése ...
            countUpFromZero(confidenceAnim, confidenceValue, r.results.confidence, '$%');
            countUpFromZero(countAnim, countValue, r.results.count, '$ db');
            // ... elindítása
            confidenceAnim.animate(valueAnimDuration, 32);
            countAnim.animate(valueAnimDuration / 2, 24);
            
            visitedResults.push(img3.page);
        }
        else {
            confidenceAnim.cancel();
            countAnim.cancel();
            
            confidenceValue.textContent = `${r.results.confidence}%`;
            countValue.textContent = `${r.results.count} db`;
        }
    }
    
    // képek között mozgatáskor meghívja az animációt
    img3.container.addEventListener("flipped", () => {
        let r = patternMatchResults![img3.page];
        imgTitle.textContent = `${r.name}`
        animateResults(r);
    })
    
    let resultsToggle = () => {
        
        btnResults.setDirection(btnResultsShow ? 90 : -90); // irányt vált; szintén megoldhattam volna CSS-el de mostmár így marad
        
        resultAnim['fade']?.pause();
        resultAnim['height']?.pause();
        
        resultAnim['height'] = resultsBox.animate([
            { paddingTop: `${btnResultsShow ? paddingTop : 0}px`, offset: 1.0 },
            { paddingBottom: `${btnResultsShow ? paddingBottom : 0}px`, offset: 1.0 },
            { gridTemplateRows: `${btnResultsShow ? 1 : 0}fr`, offset: 1.0 }
        ], {
            duration: resultsShowDuration,
            easing: easings.exponential.out,
            fill: "forwards"
        });
        
        resultAnim['fade'] = resultsBox.animate([
            { opacity: `${btnResultsShow ? 100 : 0}%`, offset: 1.0 },
        ], {
            duration: resultsShowDuration,
            easing: btnResultsShow ? easings.exponential.out : easings.exponential.in,
            fill: "forwards"
        });
        
        if (btnResultsShow) {
            resultsBox.classList.remove('invisible');
            let r = patternMatchResults![img3.page];
            imgTitle.textContent = `${r.name}`;
            
            animateResults(r);
            
            let scroll = resultsBox.scrollHeight;
            document.documentElement.style.height = `calc(100% + ${scroll}px)`;
            resultsContainer.scrollIntoView({ behavior: "smooth" });
        }
        else {
            document.documentElement.style.height = `auto`;
            resultAnim['fade'].onfinish = () => {
                resultsBox.classList.add('invisible');
            }
        }
    }
    
    btnResults.button.onclick = () => {
        btnResultsShow = !btnResultsShow && patternMatchResults !== null; // kikapcsolva marad ha nincs adat
        resultsToggle();
    };
}