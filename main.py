from pathlib import Path
import joblib
from fastapi import FastAPI
from fastapi.responses import FileResponse
import pandas as pd
from pydantic import BaseModel , Field 
from typing import Literal
from fastapi.middleware.cors import CORSMiddleware

BASE_DIR = Path(__file__).resolve().parent

# 2 functions: dump and load
# for loading a file we use .dump and to upload a file we use .load
model = joblib.load(BASE_DIR / 'Mental_Health_Model.pkl')
app = FastAPI() #app is an object it can create get ,post ,put route as well
#first pydantic model 
app.add_middleware(
     CORSMiddleware,
     allow_origins=['*'],
     allow_methods = ['*'],
     allow_headers = ['*'],
)
class StudentData(BaseModel):
  Age                :int = Field(... , ge =10 , le =100)
  Gender                : Literal['Male','Female']     
  Country                    : str             
  Academic_Level        : Literal['Undergraduate', 'Graduate', 'High School']      
  Most_Used_Platform         : Literal[ 'Facebook',  'LinkedIn', 'Instagram',  'Snapchat',   'Twitter',   'YouTube',
    'TikTok',      'LINE', 'KakaoTalk', 'VKontakte',  'WhatsApp',    'WeChat']     
  Purpose_Of_Use              : Literal['Networking', 'Education', 'Entertainment', 'News'] 
  Avg_Daily_Usage_Hours      : float  = Field(..., ge = 0 , le = 24)
  Daily_Unlocks              : int = Field(... , ge = 0)
  Study_Hours                :float = Field (..., ge = 0 ,le = 24)
  Physical_Activity_Hours    :float =  Field (..., ge = 0 ,le = 24)
  Sleep_Hours_Per_Night     : float  = Field (..., ge = 0 ,le = 24)
  Stress_Level              : Literal['Medium', 'Low', 'Very High', 'High']
 #describe what issend back 
class PredictionResponse(BaseModel):
      predicted_mental_health_score: float

@app.get('/') #get is used for retriving the data
def serve_home():
    return FileResponse(BASE_DIR / 'index.html')

@app.get('/style1.css')
def serve_css():
    return FileResponse(BASE_DIR / 'style1.css', media_type='text/css')

@app.get('/app.js')
def serve_js():
    return FileResponse(BASE_DIR / 'app.js', media_type='application/javascript')

@app.get('/health')
def greet():
    return {"welcome to mayera khan's world"}
top_countries =['Other', 'India','USA','Canada','Australia','UK','Germany', 'Mexico', 'Turkey','France']
@app.post('/predict',response_model=PredictionResponse )
def predict( data:StudentData):
 country_group = data.Country if data.Country  in top_countries else "other"
 input_row = pd.DataFrame([{
 'Age': data.Age,
 'Gender' : data.Gender,
 'Country': data.Country,
 'Academic_Level':data.Academic_Level,
 'Most_Used_Platform':data.Most_Used_Platform,
 'Purpose_Of_Use':data.Purpose_Of_Use, 
 'Avg_Daily_Usage_Hours' : data.Avg_Daily_Usage_Hours,
 'Daily_Unlocks': data.Daily_Unlocks,
 'Study_Hours': data.Study_Hours, 
 'Physical_Activity_Hours': data.Physical_Activity_Hours,
 'Sleep_Hours_Per_Night' : data.Sleep_Hours_Per_Night,
 'Stress_Level' : data.Stress_Level,
 'grouped': country_group
}])
 prediction = model.predict(input_row)[0] 
 return PredictionResponse(predicted_mental_health_score = prediction)