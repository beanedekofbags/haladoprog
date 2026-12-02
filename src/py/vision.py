from re import U

import ollama
from werkzeug.datastructures.file_storage import FileStorage
from src.py.classes.image import ImageInput, ImageSearchResult, ImageOutput
from src.py.util import make_error

model = "qwen3.5:4b"

def patternMatchSingle(imgs_ref: list[ImageInput], img_trg: ImageInput, description: str):

    setup_desc_yes = "Use the description provided by the user as a point of reference for finding a match between the reference image (or images) and the target image."
    user_desc_yes = f"The description is: \"{description}\"."
    setup_desc_no = "Try to find a common pattern between the reference images, or find a key pattern in the reference image if there is only one reference image. Then use this as a point of reference for finding a match between the reference image (or images) and the target image."
    user_desc_no = ""
    
    setup = {'role':'system', 'content': f"""
        You are provided a list of images. Every image until the last one is to be used as your reference. The last image in the list is the target image which you will be comparing the references against. If there are only two images, then the first one is the reference, the second one is the target.
        Your task is to match the reference image (or images) against the target image.
        {setup_desc_yes if description != "" else setup_desc_no}
        It is possible that there are no matches between the reference image (or images) and the target.
        Your output will be a JSON response with the following structure:
            - "count" = If there is a matching pattern in the target image, how many occurrences of it there are.
            - "confidence" = If there is a matching pattern in the target image, a confidence value (0-100) for how well the patterns match between the reference image (or images) and the target image. 0 means they do not match at all, 100 means they match perfectly.
    """}
    
    print(f"Analyzing {img_trg.name}")
    response = ollama.chat(
        model=model,
        messages=[
            setup,
            {
                'role':'user',
                'content': user_desc_yes if description != "" else user_desc_no,
                'images': [ *[ref.imgdata for ref in imgs_ref], img_trg.imgdata ]
            }
        ],
        options = {
            "num_ctx": 32768,
            "temperature": 0
        },
        format=ImageSearchResult.model_json_schema()
    )
    if (response.done):
        result = ImageSearchResult.model_validate_json(response.message.content)
        return ImageOutput(img_trg.name, result).json()

def patternMatchMultiple(imgs_ref: list[ImageInput], imgs_trg: list[ImageInput], description: str):
    return [ patternMatchSingle(imgs_ref, img, description) for img in imgs_trg ]