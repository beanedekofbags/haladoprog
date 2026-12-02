from flask import Flask, request
from flask import render_template as template
from src.py.vision import patternMatchSingle
from src.py.classes.image import ImageInput
from src.py.util import make_error

app = Flask(__name__)

allowed_types = [
    'image/png',
    'image/jpeg',
    'image/webp'
]

@app.get('/')
def index():
    return template("index.html")

@app.post('/api/vision')
def vision():
    try:
        files = request.files
        desc = request.form['img-desc']
        print(files)
        
        img1 = request.files.getlist('img-input-1')
        img2 = request.files.get('img-input-2')

        print(img1)
        print(img2)
        print(desc)

        if (not img1) or (not img2):
            return make_error(400, description='Nincsen megadva elegendő kép!')

        filetype_img1 = any(i.content_type not in allowed_types for i in img1)
        filetype_img2 = img2.content_type not in allowed_types
        if filetype_img1 or filetype_img2:
            return make_error(422, description='Hibás képformátum!')

        result = patternMatchSingle(
            [ImageInput(img.stream.read(), img.filename) for img in img1],
            ImageInput(img2.stream.read(), img2.filename),
            desc
        )
        return {
            "data": result
        }
    except ConnectionError:
        return make_error(503, description='Hiba lépett fel az Ollama-hoz kapcsolódáskor!')
    except Exception as e:
        print(repr(e))
        return make_error(500, description='Váratlan szerverhiba lépett fel!')

    #teszt értékek
        
        #results = []
        #for img in img2:
        #    results.append(
        #        { "name": img.filename, "results": { "confidence": 78, "count": 99 } }
        #    )
        #return {
        #    "message": f"{results}",
        #    "result": results
        #}
        
if __name__ == '__main__':
    app.run(port=5000)